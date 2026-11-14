-- Phase 5 - availability and the team, edited in Siddhesh's dashboard.
--
-- • availability: one row with the weekly hours and session rules. The backend
--   reads it (secret key) whenever it works out open times, and uses
--   src/config/booking.config.ts until the row exists. Payment, confirmation
--   and refund rules stay in that file: they match the refund policy's words.
-- • time_off: whole days or hours Siddhesh is away; nobody can book into them.
--   Bookings already made aren't touched (the dashboard lists them).
-- • admin_emails gains a display name and `notify` (who gets booking emails);
--   team() lists the team with when each person last signed in.
--
-- Admins read and write all of it from the dashboard under row-level security
-- (docs/dashboard/SKILL.md).

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Stamps the time and the signed-in editor on a row (null editor for the backend or the SQL editor).
create or replace function public.stamp_editor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

-- True for seven weekdays (Sunday first) of opening hours: each day a list of
-- ["HH:MM", "HH:MM"] pairs, opening before closing, in order, not overlapping.
-- An empty day is closed.
create or replace function public.valid_hours(p_hours jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  day_hours jsonb;
  pair jsonb;
  previous_close text;
begin
  if jsonb_typeof(p_hours) is distinct from 'array' or jsonb_array_length(p_hours) <> 7 then
    return false;
  end if;
  for day_hours in select d.value from jsonb_array_elements(p_hours) with ordinality as d (value, n) order by d.n loop
    if jsonb_typeof(day_hours) <> 'array' or jsonb_array_length(day_hours) > 6 then
      return false;
    end if;
    previous_close := '';
    for pair in select p.value from jsonb_array_elements(day_hours) with ordinality as p (value, n) order by p.n loop
      if jsonb_typeof(pair) <> 'array'
        or jsonb_array_length(pair) <> 2
        or jsonb_typeof(pair -> 0) <> 'string'
        or jsonb_typeof(pair -> 1) <> 'string'
        or (pair ->> 0) !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or (pair ->> 1) !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or (pair ->> 0) >= (pair ->> 1)
        or (pair ->> 0) < previous_close
      then
        return false;
      end if;
      previous_close := pair ->> 1;
    end loop;
  end loop;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Availability: weekly hours and session rules (one row)
-- ---------------------------------------------------------------------------

create table public.availability (
  -- A single row: the key can only be true.
  id boolean primary key default true check (id),
  -- Opening hours per weekday, Sunday first, IST, 24-hour: [[["10:00", "13:00"], …], …].
  hours jsonb not null check (public.valid_hours(hours)),
  -- Free time kept after every session.
  gap_minutes integer not null check (gap_minutes between 0 and 120),
  -- Sessions start on this grid from opening time.
  step_minutes integer not null check (step_minutes in (15, 20, 30, 45, 60)),
  -- The earliest bookable time is this far from now (up to 14 days).
  min_notice_minutes integer not null check (min_notice_minutes between 0 and 20160),
  -- Bookable days: today and this many after it.
  max_days_ahead integer not null check (max_days_ahead between 1 and 180),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.availability is
  'When consultations can be booked (one row). Until it exists the backend uses src/config/booking.config.ts.';

create trigger availability_stamp_editor
  before insert or update on public.availability
  for each row execute function public.stamp_editor();

alter table public.availability enable row level security;
revoke all on table public.availability from anon, authenticated;
grant select, insert, update on table public.availability to authenticated;

create policy "Admins see the hours"
  on public.availability for select to authenticated
  using ((select public.is_admin()));

create policy "Admins set the hours"
  on public.availability for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins change the hours"
  on public.availability for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Time off: when Siddhesh is away
-- ---------------------------------------------------------------------------

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Whole days (shown as dates) or part of a day (shown with times).
  all_day boolean not null default false,
  -- Private: clients only see that the time isn't open.
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  check (ends_at > starts_at),
  check (ends_at <= starts_at + interval '366 days')
);

comment on table public.time_off is 'Days or hours nobody can book. Existing bookings in them are left as they are.';

create index time_off_ends_at_idx on public.time_off (ends_at);

create trigger time_off_stamp_editor
  before insert or update on public.time_off
  for each row execute function public.stamp_editor();

alter table public.time_off enable row level security;
revoke all on table public.time_off from anon, authenticated;
grant select, insert, delete on table public.time_off to authenticated;
grant update (starts_at, ends_at, all_day, note) on table public.time_off to authenticated;

create policy "Admins see time off"
  on public.time_off for select to authenticated
  using ((select public.is_admin()));

create policy "Admins add time off"
  on public.time_off for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins change time off"
  on public.time_off for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins remove time off"
  on public.time_off for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- The team: names and booking emails
-- ---------------------------------------------------------------------------

alter table public.admin_emails
  add column name text not null default '' check (char_length(name) <= 60 and name = btrim(name)),
  add column notify boolean;

comment on column public.admin_emails.name is 'How the dashboard names this person ("Priya"); empty = show the email.';
comment on column public.admin_emails.notify is
  'Gets booking emails (new requests, cancellations). Null = the default: owners yes, admins no.';

-- The signed-in person's proven email (lowercase), or null.
create or replace function public.my_verified_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email)
  from auth.users u
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null;
$$;

-- Only the name and booking emails can change; who is the owner is set in the SQL editor.
grant update (name, notify) on table public.admin_emails to authenticated;

create policy "The owner edits anyone; admins edit themselves"
  on public.admin_emails for update to authenticated
  using ((select public.is_owner()) or email = (select public.my_verified_email()))
  with check ((select public.is_owner()) or email = (select public.my_verified_email()));

-- The team for the dashboard, owners first: each email with its name, whether
-- it gets booking emails, and when that person last signed in (null = not yet).
-- Empty for anyone who isn't an admin.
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
  where public.is_admin()
  order by a.is_owner desc, a.created_at, a.email;
$$;

revoke execute on function public.my_verified_email(), public.team() from public, anon;
grant execute on function public.my_verified_email(), public.team() to authenticated;
-- valid_hours stays callable: the hours check runs it as whoever saves them.
revoke execute on function public.stamp_editor() from public, anon, authenticated;
