-- Phase 3 — accounts: profiles, admin emails, bookings (read side), saved kundlis.
--
-- Row-level security is on for every table:
--   • people see and edit only their own rows;
--   • admins (a verified email listed in admin_emails) see everything;
--   • nothing here is readable without signing in.
-- Bookings are written only by the backend with the secret key (Phase 4), so
-- signed-in visitors get read access only. See docs/supabase/SKILL.md.
--
-- Every function sets `search_path = ''` and names its schemas in full, so a
-- table or function someone creates elsewhere can never be picked up by mistake.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Keeps `updated_at` current on every update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin emails: who may open Siddhesh's dashboard
-- ---------------------------------------------------------------------------

create table public.admin_emails (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  -- The owner (Siddhesh) manages this list; owner rows are added in the SQL editor only.
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.admin_emails is
  'Emails allowed into the dashboard. A listed email counts only once its owner has proven it (sign-in code or Google).';

-- True when the signed-in person's verified email is on the admin list.
-- `security definer` so it can look at auth.users, which visitors can't read.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_emails a
    join auth.users u on lower(u.email) = a.email
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;

-- True when the signed-in person is the owner.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_emails a
    join auth.users u on lower(u.email) = a.email
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and a.is_owner
  );
$$;

-- 'owner', 'admin' or 'client': where the website sends someone after signing in.
create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_owner() then 'owner'
    when public.is_admin() then 'admin'
    else 'client'
  end;
$$;

revoke execute on function public.is_admin(), public.is_owner(), public.my_role() from public, anon;
grant execute on function public.is_admin(), public.is_owner(), public.my_role() to authenticated;

alter table public.admin_emails enable row level security;
revoke all on table public.admin_emails from anon, authenticated;
grant select, insert, delete on table public.admin_emails to authenticated;

create policy "Admins can see the admin list"
  on public.admin_emails for select to authenticated
  using ((select public.is_admin()));

create policy "The owner adds admins"
  on public.admin_emails for insert to authenticated
  with check ((select public.is_owner()) and not is_owner);

create policy "The owner removes admins"
  on public.admin_emails for delete to authenticated
  using ((select public.is_owner()) and not is_owner);

-- ---------------------------------------------------------------------------
-- Profiles: one per account
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Copied from auth.users (kept in step by a trigger) so admins can list clients.
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 80),
  phone text not null default '' check (char_length(phone) <= 20 and phone ~ '^[0-9+() -]*$'),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  -- The person's own birth details ({ name, date, time, place }), to fill the tools and booking forms.
  birth_details jsonb check (
    birth_details is null
    or (jsonb_typeof(birth_details) = 'object' and octet_length(birth_details::text) <= 2000)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per account, created when the account is.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
-- Only these columns can be changed from the website; id and email cannot.
grant update (full_name, phone, locale, birth_details) on table public.profiles to authenticated;

create policy "People see their own profile; admins see all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "People edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Bookings (written by the backend in Phase 4; read here)
-- ---------------------------------------------------------------------------

-- held → awaiting_approval → confirmed → completed | no_show
-- awaiting_approval → declined → refund_pending → refunded; held → expired.
-- A reschedule keeps the booking confirmed and is recorded in booking_events.
create type public.booking_status as enum (
  'held',
  'awaiting_approval',
  'confirmed',
  'completed',
  'no_show',
  'declined',
  'refund_pending',
  'refunded',
  'expired'
);

-- A short code people can read out on the phone, e.g. "VL-7K3Q9M" (no 0/O or 1/I).
create or replace function public.new_booking_reference()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text := 'VL-';
begin
  for i in 1..6 loop
    code := code || substr(alphabet, 1 + floor(random() * 32)::int, 1);
  end loop;
  return code;
end;
$$;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default public.new_booking_reference(),
  -- Empty for a guest booking until that email signs in (see attach_guest_bookings).
  user_id uuid references auth.users (id) on delete set null,
  service_slug text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.booking_status not null default 'held',
  contact_name text not null check (char_length(contact_name) between 1 and 80),
  contact_email text not null check (contact_email = lower(btrim(contact_email)) and contact_email like '%_@_%'),
  contact_phone text not null default '' check (char_length(contact_phone) <= 20),
  locale text not null default 'en' check (locale in ('en', 'hi', 'mr')),
  -- What the service asks for: birth details, a partner's, a property address or a question.
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  amount_paise integer not null check (amount_paise >= 0),
  meet_url text,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index bookings_user_id_idx on public.bookings (user_id);
create index bookings_guest_email_idx on public.bookings (contact_email) where user_id is null;
create index bookings_starts_at_idx on public.bookings (starts_at);

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

alter table public.bookings enable row level security;
revoke all on table public.bookings from anon, authenticated;
grant select on table public.bookings to authenticated;

create policy "People see their own bookings; admins see all"
  on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Every change to a booking, oldest first. Notes here are shown to the client;
-- Siddhesh's private notes get their own table with the dashboard (Phase 5).
create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 40),
  from_status public.booking_status,
  to_status public.booking_status,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index booking_events_booking_id_idx on public.booking_events (booking_id, created_at);

alter table public.booking_events enable row level security;
revoke all on table public.booking_events from anon, authenticated;
grant select on table public.booking_events to authenticated;

create policy "People see the history of bookings they can see"
  on public.booking_events for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.user_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

-- ---------------------------------------------------------------------------
-- Guest bookings join the account that proves the same email
-- ---------------------------------------------------------------------------

-- Gives `p_user` every guest booking made with `p_email`. Never takes a booking
-- that already belongs to an account. Internal: not callable from the website.
create or replace function public.attach_guest_bookings(p_user uuid, p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  attached integer;
begin
  if p_user is null or coalesce(btrim(p_email), '') = '' then
    return 0;
  end if;
  update public.bookings
    set user_id = p_user
    where user_id is null
      and contact_email = lower(btrim(p_email));
  get diagnostics attached = row_count;
  return attached;
end;
$$;

revoke execute on function public.attach_guest_bookings(uuid, text) from public, anon, authenticated;

-- For a signed-in person: picks up guest bookings made with their verified email
-- since they last signed in (the account page calls this). Returns how many.
create or replace function public.claim_my_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified_email text;
begin
  select u.email into verified_email
    from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null;
  return public.attach_guest_bookings((select auth.uid()), verified_email);
end;
$$;

revoke execute on function public.claim_my_bookings() from public, anon;
grant execute on function public.claim_my_bookings() to authenticated;

-- ---------------------------------------------------------------------------
-- Keeping profiles and bookings in step with auth.users
-- ---------------------------------------------------------------------------

-- A new account gets its profile: name from Google (or the sign-up form) and
-- the language the visitor was using.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted text := meta ->> 'locale';
begin
  insert into public.profiles (id, email, full_name, locale)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(btrim(coalesce(meta ->> 'full_name', meta ->> 'name', '')), 80),
    case when wanted in ('en', 'hi', 'mr') then wanted else 'en' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Keeps the profile's email current, and attaches guest bookings once the
-- email is proven: at sign-up with Google, or when the sign-in code is used.
create or replace function public.handle_auth_user_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.email is distinct from old.email then
    update public.profiles set email = lower(coalesce(new.email, '')) where id = new.id;
  end if;
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null or new.email is distinct from old.email) then
    perform public.attach_guest_bookings(new.id, new.email);
  end if;
  return new;
end;
$$;

revoke execute on function public.handle_new_user(), public.handle_auth_user_change() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger on_auth_user_changed
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user_change();

-- ---------------------------------------------------------------------------
-- Saved kundlis: charts a person keeps in their account
-- ---------------------------------------------------------------------------

create table public.saved_kundlis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  -- { name, date, time, place } — the same shape as the tools' share links.
  birth jsonb not null check (
    jsonb_typeof(birth) = 'object'
    and birth ? 'date' and birth ? 'time' and birth ? 'place'
    and octet_length(birth::text) <= 2000
  ),
  created_at timestamptz not null default now()
);

create index saved_kundlis_user_id_idx on public.saved_kundlis (user_id, created_at desc);

-- At most 100 per person, so one account can't fill the free database.
create or replace function public.limit_saved_kundlis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_kundlis where user_id = new.user_id) >= 100 then
    raise exception 'saved_kundli_limit' using errcode = 'P0001', hint = 'At most 100 saved kundlis per account.';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_saved_kundlis() from public, anon, authenticated;

create trigger saved_kundlis_limit
  before insert on public.saved_kundlis
  for each row execute function public.limit_saved_kundlis();

alter table public.saved_kundlis enable row level security;
revoke all on table public.saved_kundlis from anon, authenticated;
grant select, insert, delete on table public.saved_kundlis to authenticated;
grant update (label) on table public.saved_kundlis to authenticated;

create policy "People see their own saved kundlis"
  on public.saved_kundlis for select to authenticated
  using (user_id = (select auth.uid()));

create policy "People save kundlis to their own account"
  on public.saved_kundlis for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "People rename their own saved kundlis"
  on public.saved_kundlis for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "People delete their own saved kundlis"
  on public.saved_kundlis for delete to authenticated
  using (user_id = (select auth.uid()));
