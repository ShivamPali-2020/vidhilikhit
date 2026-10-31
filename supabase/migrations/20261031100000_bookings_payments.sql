-- Phase 4: online booking and payments (docs/booking-payments/SKILL.md).
--
-- * bookings: live bookings can't overlap (each blocks its time plus the gap
--   after it), a deadline to confirm, the Google Calendar event, and a
--   'cancelled' status for a booking the client cancels before it's confirmed.
-- * payments / refunds: Razorpay orders, payments and refunds. The booking's
--   client and admins can read them; only the backend writes them.
-- * google_connection: the owner's Google Calendar connection. Backend only.
-- * move_booking(), expire_stale_holds(), complete_past_bookings(): how the
--   backend moves bookings along, each change recorded in booking_events.
-- * A pg_cron job calls the backend's sweep every 5 minutes (expired holds,
--   unconfirmed bookings, finished sessions; it also keeps the project awake).
--
-- The backend writes with the project's secret key, which bypasses row-level
-- security; the website never writes these tables.

alter type public.booking_status add value if not exists 'cancelled';

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column gap_minutes smallint not null default 0 check (gap_minutes between 0 and 120),
  add column busy_until timestamptz,
  add column confirm_by timestamptz,
  add column calendar_event_id text check (char_length(calendar_event_id) <= 200);

comment on column public.bookings.busy_until is
  'ends_at plus gap_minutes (set by a trigger): the time this booking keeps free of others.';
comment on column public.bookings.confirm_by is
  'While awaiting approval: Siddhesh confirms before this, or the sweep declines it (Razorpay releases the held payment soon after).';

update public.bookings set busy_until = ends_at + make_interval(mins => gap_minutes::int);
alter table public.bookings alter column busy_until set not null;

create or replace function public.set_booking_busy_until()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.busy_until := new.ends_at + make_interval(mins => new.gap_minutes::int);
  return new;
end;
$$;

create trigger bookings_set_busy_until
  before insert or update of ends_at, gap_minutes on public.bookings
  for each row execute function public.set_booking_busy_until();

-- Two live bookings can never hold the same time, even if two people pay at once.
alter table public.bookings
  add constraint bookings_no_overlap
  exclude using gist (tstzrange(starts_at, busy_until, '[)') with &&)
  where (status in ('held', 'awaiting_approval', 'confirmed'));

create index bookings_held_idx on public.bookings (hold_expires_at) where status = 'held';
create index bookings_confirm_by_idx on public.bookings (confirm_by) where status = 'awaiting_approval';

-- ---------------------------------------------------------------------------
-- Payments and refunds
-- ---------------------------------------------------------------------------

-- created: order made; authorized: paid and held (not charged); captured:
-- charged when Siddhesh confirmed; failed: the attempt failed; refunded: all
-- of it went back (a held payment released, or a full refund).
create type public.payment_status as enum ('created', 'authorized', 'captured', 'failed', 'refunded');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  razorpay_order_id text not null unique check (char_length(razorpay_order_id) <= 64),
  razorpay_payment_id text unique check (char_length(razorpay_payment_id) <= 64),
  amount_paise integer not null check (amount_paise > 0),
  refunded_paise integer not null default 0 check (refunded_paise >= 0 and refunded_paise <= amount_paise),
  status public.payment_status not null default 'created',
  method text check (char_length(method) <= 40),
  authorized_at timestamptz,
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  razorpay_refund_id text unique check (char_length(razorpay_refund_id) <= 64),
  amount_paise integer not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index refunds_payment_id_idx on public.refunds (payment_id);

create trigger refunds_set_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

alter table public.payments enable row level security;
alter table public.refunds enable row level security;
revoke all on table public.payments, public.refunds from anon, authenticated;
grant select on table public.payments, public.refunds to authenticated;

create policy "People see payments for bookings they can see"
  on public.payments for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.user_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

create policy "People see refunds of payments they can see"
  on public.refunds for select to authenticated
  using (
    exists (
      select 1 from public.payments p
      join public.bookings b on b.id = p.booking_id
      where p.id = payment_id
        and (b.user_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

-- ---------------------------------------------------------------------------
-- Google Calendar connection (one row)
-- ---------------------------------------------------------------------------

create table public.google_connection (
  id boolean primary key default true check (id),
  email text not null check (char_length(email) <= 320),
  -- Encrypted by the backend (AES-GCM); the key is the GOOGLE_TOKEN_KEY secret.
  refresh_token text not null,
  connected_by uuid references auth.users (id) on delete set null,
  connected_at timestamptz not null default now()
);

comment on table public.google_connection is
  'The Google account whose calendar takes bookings (busy times, events with Meet links). Only the backend reads it.';

alter table public.google_connection enable row level security;
revoke all on table public.google_connection from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Moving bookings along (backend only)
-- ---------------------------------------------------------------------------

-- Moves a booking from one of `p_from` to `p_to` and records it in its
-- history, in one step. Returns the booking, or nothing when it wasn't in one
-- of `p_from` (someone else moved it first). `p_patch` may set confirm_by,
-- meet_url and calendar_event_id.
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

-- Frees times held for payments that never came. Returns how many.
create or replace function public.expire_stale_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired_count integer;
begin
  with expired as (
    update public.bookings
       set status = 'expired', hold_expires_at = null
     where status = 'held' and hold_expires_at < now()
    returning id
  ), logged as (
    insert into public.booking_events (booking_id, kind, from_status, to_status)
    select id, 'hold_expired', 'held', 'expired' from expired
    returning 1
  )
  select count(*) into expired_count from logged;
  return expired_count;
end;
$$;

-- Marks confirmed sessions as completed an hour after they end. Returns how many.
create or replace function public.complete_past_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  completed_count integer;
begin
  with done as (
    update public.bookings
       set status = 'completed'
     where status = 'confirmed' and ends_at < now() - interval '1 hour'
    returning id
  ), logged as (
    insert into public.booking_events (booking_id, kind, from_status, to_status)
    select id, 'completed', 'confirmed', 'completed' from done
    returning 1
  )
  select count(*) into completed_count from logged;
  return completed_count;
end;
$$;

revoke execute on function
  public.move_booking(uuid, public.booking_status[], public.booking_status, text, text, jsonb),
  public.expire_stale_holds(),
  public.complete_past_bookings(),
  public.set_booking_busy_until()
from public, anon, authenticated;
grant execute on function
  public.move_booking(uuid, public.booking_status[], public.booking_status, text, text, jsonb),
  public.expire_stale_holds(),
  public.complete_past_bookings()
to service_role;

-- ---------------------------------------------------------------------------
-- Every 5 minutes: the backend's sweep (only where pg_cron exists, so the
-- test database skips it). The request carries the vault secret `cron_secret`
-- (stored once by the owner, never in a migration); the backend compares it
-- with its CRON_SECRET. Moving the backend means changing this URL.
-- ---------------------------------------------------------------------------

do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron with schema pg_catalog;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule(
      'booking-sweep',
      '*/5 * * * *',
      $job$
        select net.http_post(
          url := 'https://jvafbdaadvygldiergic.supabase.co/functions/v1/api/cron/sweep',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 20000
        );
      $job$
    );
  end if;
end;
$cron$;
