-- Phase 5 - emails around a session, sent by the backend's sweep: a reminder
-- the day before a confirmed session, and after a completed one, a request
-- for a review. Each claim function marks the bookings it returns in one
-- step, so two sweeps never email the same client twice. The backend records
-- each email in the booking's history once it's sent, and gives the claim
-- back when it couldn't be (the next sweep tries again).
-- Timing comes from `sessionEmails` in src/config/booking.config.ts.
-- See docs/booking-payments/SKILL.md.

alter table public.bookings
  add column reminded_for timestamptz,
  add column review_asked_at timestamptz;

comment on column public.bookings.reminded_for is
  'The session time the last reminder email was about (a moved session is reminded again).';
comment on column public.bookings.review_asked_at is
  'When the client was emailed a request for a review (once).';

-- Confirmed sessions starting within p_before but more than p_min_ahead from
-- now, not yet reminded for this time, and not confirmed or moved within that
-- window (that email has just told the client everything).
create function public.claim_reminders(p_before interval, p_min_ahead interval)
returns setof public.bookings
language sql
security definer
set search_path = ''
as $$
  update public.bookings b
     set reminded_for = b.starts_at
   where b.status = 'confirmed'
     and b.starts_at > now() + p_min_ahead
     and b.starts_at <= now() + p_before
     and b.reminded_for is distinct from b.starts_at
     and not exists (
       select 1
         from public.booking_events e
        where e.booking_id = b.id
          and e.kind in ('confirmed', 'confirmed_new_time', 'rescheduled')
          and e.created_at > b.starts_at - p_before
     )
  returning b.*;
$$;

-- Completed sessions that ended at least p_after ago (and within p_within),
-- whose client hasn't reviewed yet (this booking or under their email) and
-- wasn't asked within p_quiet. One booking per client at a time.
create function public.claim_review_requests(p_after interval, p_within interval, p_quiet interval)
returns setof public.bookings
language sql
security definer
set search_path = ''
as $$
  with candidates as (
    select distinct on (b.contact_email) b.id
      from public.bookings b
     where b.status = 'completed'
       and b.review_asked_at is null
       and b.ends_at <= now() - p_after
       and b.ends_at > now() - p_within
       and not exists (
         select 1 from public.reviews r where r.booking_id = b.id or r.email = b.contact_email
       )
       and not exists (
         select 1 from public.bookings o where o.contact_email = b.contact_email and o.review_asked_at > now() - p_quiet
       )
     order by b.contact_email, b.ends_at desc
  )
  update public.bookings b
     set review_asked_at = now()
    from candidates c
   where b.id = c.id
     and b.review_asked_at is null
  returning b.*;
$$;

revoke execute on function public.claim_reminders(interval, interval) from public, anon, authenticated;
revoke execute on function public.claim_review_requests(interval, interval, interval) from public, anon, authenticated;
grant execute on function public.claim_reminders(interval, interval) to service_role;
grant execute on function public.claim_review_requests(interval, interval, interval) to service_role;
