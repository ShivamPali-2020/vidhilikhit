-- The calendar (docs/dashboard/SKILL.md → Calendar; docs/booking-payments/SKILL.md → Google Calendar)
--
-- * calendar_settings: one row, the backend's only. Who else is invited to
--   every confirmed session ("Also invite": Siddhesh's personal Gmail), the
--   other Google calendars read for busy times (his personal one, shared with
--   the booking account as free/busy only), and where reading the booking
--   calendar's changes got to (Google's sync token).
-- * bookings.request_event_id: a waiting request's grey "Requested" event in
--   Google Calendar (tentative, doesn't block the time).
-- * bookings.calendar_flag: a confirmed session's event was moved or deleted
--   in Google Calendar; Siddhesh decides what happens (nothing moves by
--   itself). Not money: the team sees it like the booking's time.
-- * dashboard_calendar(): the bookings in a stretch of dates, light, for the
--   dashboard's Calendar page (amounts for owners only).
-- * Live updates: every change to a booking or to time off is broadcast on the
--   private Realtime topic `dashboard:bookings` as its id and status only, so
--   open calendars reload what they show (team members never receive amounts).

create table public.calendar_settings (
  id boolean primary key default true check (id),
  also_invite text[] not null default '{}' check (cardinality(also_invite) <= 10),
  extra_calendars text[] not null default '{}' check (cardinality(extra_calendars) <= 5),
  sync_token text,
  synced_at timestamptz,
  sync_error text check (char_length(sync_error) <= 300),
  updated_at timestamptz not null default now()
);

comment on table public.calendar_settings is
  'Google Calendar settings and sync state (one row). Backend only: owners change it through the API.';

alter table public.calendar_settings enable row level security;
revoke all on table public.calendar_settings from anon, authenticated;

alter table public.bookings
  add column request_event_id text check (char_length(request_event_id) <= 200),
  add column calendar_flag jsonb check (
    calendar_flag is null
    or (
      jsonb_typeof(calendar_flag) = 'object'
      and calendar_flag ->> 'kind' in ('moved', 'removed')
      and (calendar_flag ->> 'kind' = 'removed' or (calendar_flag ? 'startsAt' and calendar_flag ? 'endsAt'))
    )
  );

comment on column public.bookings.request_event_id is
  'A waiting request''s tentative "Requested" event in the booking Google Calendar.';
comment on column public.bookings.calendar_flag is
  'The session''s event was changed in Google Calendar: { kind: "moved", startsAt, endsAt } or { kind: "removed" }.';

grant select (calendar_flag) on table public.bookings to authenticated;

-- The bookings in a stretch of time (at most 62 days), as the team may see
-- them, for the Calendar page. A client's unfinished payments are left out
-- (a payment link the team sent stays), as on the Bookings page.
create function public.dashboard_calendar(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid,
  reference text,
  service_slug text,
  starts_at timestamptz,
  ends_at timestamptz,
  busy_until timestamptz,
  status public.booking_status,
  confirm_by timestamptz,
  hold_expires_at timestamptz,
  created_at timestamptz,
  contact_name text,
  contact_email text,
  contact_phone text,
  locale text,
  paid_by text,
  made_by uuid,
  meet_url text,
  consultations integer,
  calendar_flag jsonb,
  amount_paise integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '62 days' then
    raise exception 'pick at most 62 days' using errcode = '22023';
  end if;
  return query
    select b.id, b.reference, b.service_slug, b.starts_at, b.ends_at, b.busy_until, b.status, b.confirm_by,
           b.hold_expires_at, b.created_at, b.contact_name, b.contact_email, b.contact_phone, b.locale, b.paid_by,
           b.made_by, b.meet_url, (b.combo ->> 'consultations')::integer, b.calendar_flag,
           case when public.is_owner() then b.amount_paise end
      from public.bookings b
     where b.starts_at < p_to
       and b.ends_at > p_from
       and (b.status not in ('held', 'expired') or b.made_by is not null)
     order by b.starts_at, b.id
     limit 2000;
end;
$$;

revoke execute on function public.dashboard_calendar(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.dashboard_calendar(timestamptz, timestamptz) to authenticated;

-- Live updates: a booking or time off changed. Only what can't leak (an id, a
-- status), on a private topic only the team may hear.
create function public.broadcast_calendar_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed record := case when tg_op = 'DELETE' then old else new end;
begin
  perform realtime.send(
    jsonb_build_object(
      'table', tg_table_name,
      'id', changed.id,
      'status', case when tg_table_name = 'bookings' then (to_jsonb(changed) ->> 'status') end
    ),
    'changed',
    'dashboard:bookings',
    true
  );
  return null;
end;
$$;

revoke execute on function public.broadcast_calendar_change() from public, anon, authenticated;

create trigger bookings_broadcast
  after insert or update of status, starts_at, ends_at, busy_until, calendar_flag, contact_name, meet_url or delete
  on public.bookings
  for each row execute function public.broadcast_calendar_change();

create trigger time_off_broadcast
  after insert or update or delete on public.time_off
  for each row execute function public.broadcast_calendar_change();

create policy "The team hears booking changes"
  on realtime.messages
  for select
  to authenticated
  using (realtime.topic() = 'dashboard:bookings' and public.is_admin());
