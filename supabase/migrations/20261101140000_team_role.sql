-- Owner and team roles, and payments that say how they ended
-- (docs/dashboard/SKILL.md → Access, docs/booking-payments/SKILL.md).
--
-- * Team members (on the team, not owners) run the sessions and the website
--   but never see money: payments, refunds and booking amounts are for owners
--   and the booking's own client only. Amounts are read through
--   booking_amounts(), as the amount column isn't readable from the website.
-- * Team members can't change the team, the business details (`site`) or the
--   consultations' prices, order and visibility (`services`). Their words
--   (`services:<lang>`), pages, reviews, Rashifal, hours and time off stay theirs.
-- * payments.failure_reason / failed_at: why the last payment attempt failed,
--   in Razorpay's words, for the dashboard and the client's status page.

-- ---------------------------------------------------------------------------
-- Payments and refunds: owners and the booking's client
-- ---------------------------------------------------------------------------

alter table public.payments
  add column failure_reason text check (char_length(failure_reason) <= 300),
  add column failed_at timestamptz;

comment on column public.payments.failure_reason is
  'Why the last attempt failed (Razorpay''s description); kept when a later attempt succeeds.';

drop policy "People see payments for bookings they can see" on public.payments;
create policy "Clients see their own payments; owners see all"
  on public.payments for select to authenticated
  using (
    (select public.is_owner())
    or exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid()))
  );

drop policy "People see refunds of payments they can see" on public.refunds;
create policy "Clients see their own refunds; owners see all"
  on public.refunds for select to authenticated
  using (
    (select public.is_owner())
    or exists (
      select 1
      from public.payments p
      join public.bookings b on b.id = p.booking_id
      where p.id = payment_id and b.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Booking amounts
-- ---------------------------------------------------------------------------

-- Every column but amount_paise. A column added to bookings later must be
-- granted here too, or the website can't read it.
revoke select on table public.bookings from authenticated;
grant select (
  id, reference, user_id, service_slug, starts_at, ends_at, status,
  contact_name, contact_email, contact_phone, locale, details, meet_url,
  hold_expires_at, created_at, updated_at, gap_minutes, busy_until, confirm_by,
  calendar_event_id, reminded_for, review_asked_at, made_by, paid_by
) on table public.bookings to authenticated;

-- The amounts of some bookings: all of them for owners, a client's own for
-- them, nothing for team members.
create or replace function public.booking_amounts(p_ids uuid[])
returns table (id uuid, amount_paise integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.amount_paise
  from public.bookings b
  where b.id = any (p_ids)
    and (b.user_id = (select auth.uid()) or public.is_owner());
$$;

revoke execute on function public.booking_amounts(uuid[]) from public, anon;
grant execute on function public.booking_amounts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Website content: prices and business details are the owner's
-- ---------------------------------------------------------------------------

drop policy "Admins start a document" on public.site_content;
create policy "The team starts a document; prices and business details are the owner's"
  on public.site_content for insert to authenticated
  with check ((select public.is_admin()) and (key not in ('site', 'services') or (select public.is_owner())));

drop policy "Admins edit drafts" on public.site_content;
create policy "The team edits drafts; prices and business details are the owner's"
  on public.site_content for update to authenticated
  using ((select public.is_admin()) and (key not in ('site', 'services') or (select public.is_owner())))
  with check ((select public.is_admin()) and (key not in ('site', 'services') or (select public.is_owner())));

-- ---------------------------------------------------------------------------
-- The team list: owners only
-- ---------------------------------------------------------------------------

drop policy "Admins can see the admin list" on public.admin_emails;
create policy "Owners see the team"
  on public.admin_emails for select to authenticated
  using ((select public.is_owner()));

drop policy "The owner edits anyone; admins edit themselves" on public.admin_emails;
create policy "Owners edit the team"
  on public.admin_emails for update to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

-- As before (names, booking emails, last sign-in), but for owners only.
create or replace function public.team()
returns table (email text, name text, is_owner boolean, notify boolean, added_at timestamptz, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.email, a.name, a.is_owner, coalesce(a.notify, a.is_owner), a.created_at, signed.last_sign_in_at
  from public.admin_emails a
  left join lateral (
    select max(u.last_sign_in_at) as last_sign_in_at
    from auth.users u
    where lower(u.email) = a.email
      and u.email_confirmed_at is not null
  ) signed on true
  where public.is_owner()
  order by a.is_owner desc, a.created_at, a.email;
$$;
