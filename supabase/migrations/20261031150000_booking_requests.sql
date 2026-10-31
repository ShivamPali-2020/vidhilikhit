-- Requests, not holds (docs/booking-payments/SKILL.md).
--
-- Several clients may ask for the same time; only a confirmed session takes
-- it. Siddhesh (or an admin) picks which request to confirm, and confirms the
-- others at another time or declines them.
--
-- * bookings_no_overlap now covers confirmed sessions only.
-- * move_booking() can also change a booking's time (`starts_at` / `ends_at`
--   in p_patch): confirming at another time, and rescheduling a session.

alter table public.bookings drop constraint bookings_no_overlap;

-- Two confirmed sessions can never share a time (gap included), even if two
-- admins confirm at once. Requests (held, awaiting approval) may overlap.
alter table public.bookings
  add constraint bookings_no_overlap
  exclude using gist (tstzrange(starts_at, busy_until, '[)') with &&)
  where (status = 'confirmed');

comment on column public.bookings.busy_until is
  'ends_at plus gap_minutes (set by a trigger): once confirmed, the time this session keeps free of others.';

-- Moves a booking from one of `p_from` to `p_to` and records it in its
-- history, in one step. Returns the booking, or nothing when it wasn't in one
-- of `p_from` (someone else moved it first). `p_patch` may set confirm_by,
-- meet_url, calendar_event_id, and a new time (starts_at with ends_at).
create or replace function public.move_booking(
  p_id uuid,
  p_from public.booking_status[],
  p_to public.booking_status,
  p_kind text,
  p_note text default null,
  p_patch jsonb default '{}'::jsonb
)
returns setof public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.booking_status;
  moved public.bookings;
begin
  select b.status into previous from public.bookings b where b.id = p_id for update;
  if previous is null or not (previous = any (p_from)) then
    return;
  end if;

  update public.bookings b
     set status = p_to,
         starts_at = coalesce((p_patch ->> 'starts_at')::timestamptz, b.starts_at),
         ends_at = coalesce((p_patch ->> 'ends_at')::timestamptz, b.ends_at),
         hold_expires_at = case when p_to = 'held' then b.hold_expires_at end,
         confirm_by = case when p_to = 'awaiting_approval' then coalesce((p_patch ->> 'confirm_by')::timestamptz, b.confirm_by) end,
         meet_url = coalesce(p_patch ->> 'meet_url', b.meet_url),
         calendar_event_id = coalesce(p_patch ->> 'calendar_event_id', b.calendar_event_id)
   where b.id = p_id
  returning b.* into moved;

  insert into public.booking_events (booking_id, kind, from_status, to_status, note)
  values (p_id, p_kind, previous, p_to, p_note);

  return next moved;
end;
$$;

revoke execute on function
  public.move_booking(uuid, public.booking_status[], public.booking_status, text, text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.move_booking(uuid, public.booking_status[], public.booking_status, text, text, jsonb)
to service_role;
