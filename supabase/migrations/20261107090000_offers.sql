-- Offers and discounts (docs/offers/SKILL.md).
--
-- * offers: Siddhesh's sales (applied by themselves, crossed-out prices on the
--   website) and codes (typed when paying, or filled in by a link), for
--   everyone, new clients, Loyal clients, a tag or hand-picked clients. Owners
--   write them from the dashboard; the backend reads them with the secret key
--   and decides every price (the website only shows its quote).
-- * bookings keep the price as it was booked: the consultation's price, the
--   offer (a snapshot of its name and code) and what it took off, and what a
--   gateway's own offer took off (a Cashfree offer, a bank's instant discount
--   at Razorpay). amount_paise stays what the client pays.
-- * payments keep what the gateway actually charged (amount_paise) and, when
--   that was less, what the order asked (order_paise): refunds and Razorpay's
--   charge follow the amount paid.
-- * A trigger enforces an offer's limits (total uses, uses per client) as a
--   booking is made, so two clients can't take the last use at once.
-- * move_booking() can also record what a gateway charged.

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  -- Shown to clients as typed ("Diwali offer"), in every language.
  name text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  -- sale: applies by itself; code: the client types it (or a link fills it in).
  kind text not null default 'sale' check (kind in ('sale', 'code')),
  code text check (code ~ '^[A-Z0-9-]{3,20}$'),
  discount_type text not null default 'percent' check (discount_type in ('percent', 'flat')),
  percent smallint check (percent between 1 and 100),
  -- At most this much off (percent offers).
  max_discount_paise integer check (max_discount_paise between 100 and 100000000),
  flat_paise integer check (flat_paise between 100 and 100000000),
  -- The consultations (slugs) it's for; null: all of them.
  services text[] check (services is null or cardinality(services) between 1 and 200),
  -- Who: everyone, new clients (no earlier booking), Loyal, a tag, or the chosen emails.
  audience text not null default 'all' check (audience in ('all', 'new', 'loyal', 'tag', 'chosen')),
  tag_id uuid references public.client_tags (id) on delete set null,
  chosen text[] not null default '{}' check (cardinality(chosen) <= 5000),
  starts_at timestamptz not null default now(),
  -- Null: until it's paused or archived.
  ends_at timestamptz,
  -- Bookings that may use it at all, and per client (by email); null: no limit.
  max_uses integer check (max_uses between 1 and 1000000),
  per_client smallint check (per_client between 1 and 1000),
  -- Advertised in the website's top banner (offers for everyone only).
  banner boolean not null default false,
  paused boolean not null default false,
  -- Finished with: kept for the bookings that used it.
  archived_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint offers_code_for_codes check ((kind = 'code') = (code is not null)),
  constraint offers_discount check (
    (discount_type = 'percent' and percent is not null and flat_paise is null)
    or (discount_type = 'flat' and flat_paise is not null and percent is null and max_discount_paise is null)
  ),
  constraint offers_window check (ends_at is null or ends_at > starts_at),
  constraint offers_banner_for_everyone check (not banner or audience = 'all')
);

comment on table public.offers is
  'Sales and codes: owners write them in the dashboard; the backend prices bookings with them.';

-- A code belongs to one offer until that offer is archived (DIWALI can come back next year).
create unique index offers_code_key on public.offers (code) where code is not null and archived_at is null;

create trigger offers_stamp_editor
  before insert or update on public.offers
  for each row execute function public.stamp_editor();

alter table public.offers enable row level security;
revoke all on table public.offers from anon, authenticated;
grant select, delete on table public.offers to authenticated;
grant insert (
  name, kind, code, discount_type, percent, max_discount_paise, flat_paise, services, audience,
  tag_id, chosen, starts_at, ends_at, max_uses, per_client, banner, paused, archived_at
) on table public.offers to authenticated;
grant update (
  name, kind, code, discount_type, percent, max_discount_paise, flat_paise, services, audience,
  tag_id, chosen, starts_at, ends_at, max_uses, per_client, banner, paused, archived_at
) on table public.offers to authenticated;

create policy "Owners see offers" on public.offers for select to authenticated using ((select public.is_owner()));
create policy "Owners write offers" on public.offers for insert to authenticated with check ((select public.is_owner()));
create policy "Owners change offers" on public.offers for update to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

-- ---------------------------------------------------------------------------
-- What a booking cost
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column list_price_paise integer check (list_price_paise >= 0),
  add column offer_id uuid references public.offers (id) on delete set null,
  add column offer_label text check (char_length(offer_label) <= 90),
  add column offer_discount_paise integer not null default 0 check (offer_discount_paise >= 0),
  add column gateway_discount_paise integer not null default 0 check (gateway_discount_paise >= 0),
  add column gateway_offer text check (char_length(gateway_offer) <= 120),
  add constraint bookings_price_adds_up check (
    list_price_paise is null or amount_paise = list_price_paise - offer_discount_paise - gateway_discount_paise
  );

comment on column public.bookings.amount_paise is
  'What the client pays: the price less any offer (ours and the gateway''s); for a payment link, what the owner typed.';
comment on column public.bookings.list_price_paise is
  'The consultation''s price when it was booked online (null for bookings made in the dashboard).';
comment on column public.bookings.offer_label is
  'The offer as it was when used: its name, and its code for codes ("Diwali offer · DIWALI").';
comment on column public.bookings.gateway_offer is
  'An offer at the payment gateway that took gateway_discount_paise off (its name or id, when known).';

create index bookings_offer_idx on public.bookings (offer_id, contact_email) where offer_id is not null;

-- Removing an offer nobody used (once used, it's archived instead).
create policy "Owners remove unused offers" on public.offers for delete to authenticated
  using ((select public.is_owner()) and not exists (select 1 from public.bookings b where b.offer_id = offers.id));

alter table public.payments
  add column order_paise integer check (order_paise > 0),
  add column gateway_offer text check (char_length(gateway_offer) <= 120),
  add constraint payments_order_covers_charge check (order_paise is null or order_paise >= amount_paise);

comment on column public.payments.amount_paise is
  'What the gateway charged (refunds and the charge after confirming follow it).';
comment on column public.payments.order_paise is
  'What the order asked, when the gateway charged less (its own offer).';

-- Which offer a booking used isn't money: the team sees it (amounts stay the owners').
grant select (offer_id, offer_label, gateway_offer) on table public.bookings to authenticated;

-- The amounts of some bookings, now with what offers took off: all of them
-- for owners, a client's own for them, nothing for team members.
drop function public.booking_amounts(uuid[]);
create function public.booking_amounts(p_ids uuid[])
returns table (id uuid, amount_paise integer, list_price_paise integer, offer_discount_paise integer, gateway_discount_paise integer)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.amount_paise, b.list_price_paise, b.offer_discount_paise, b.gateway_discount_paise
  from public.bookings b
  where b.id = any (p_ids)
    and (b.user_id = (select auth.uid()) or public.is_owner());
$$;

revoke execute on function public.booking_amounts(uuid[]) from public, anon;
grant execute on function public.booking_amounts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- An offer's limits, checked as a booking is made
-- ---------------------------------------------------------------------------

-- A booking uses its offer while it's held (and the hold hasn't run out),
-- waiting, confirmed or done; declined, expired, cancelled and refunded ones
-- give it back. The offer's row is locked, so two bookings can't both take
-- its last use.
create or replace function public.check_offer_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.offers;
  used integer;
  mine integer;
begin
  select * into o from public.offers where id = new.offer_id for update;
  if o.id is null or o.paused or o.archived_at is not null or o.starts_at > now() or (o.ends_at is not null and o.ends_at <= now()) then
    raise exception 'offer_not_live' using errcode = 'P0001';
  end if;
  if o.max_uses is not null or o.per_client is not null then
    select count(*), count(*) filter (where b.contact_email = new.contact_email)
      into used, mine
      from public.bookings b
     where b.offer_id = o.id
       and (b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
            or (b.status = 'held' and b.hold_expires_at > now()));
    if o.max_uses is not null and used >= o.max_uses then
      raise exception 'offer_used_up' using errcode = 'P0001';
    end if;
    if o.per_client is not null and mine >= o.per_client then
      raise exception 'offer_already_used' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.check_offer_limits() from public, anon, authenticated;

create trigger bookings_offer_limits
  before insert on public.bookings
  for each row when (new.offer_id is not null)
  execute function public.check_offer_limits();

-- ---------------------------------------------------------------------------
-- move_booking(): also what a gateway charged
-- ---------------------------------------------------------------------------

-- As before (20261031150000_booking_requests.sql), and `p_patch` may also set
-- amount_paise, gateway_discount_paise and gateway_offer: the payment that
-- moves a booking on records what the gateway actually took.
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
         calendar_event_id = coalesce(p_patch ->> 'calendar_event_id', b.calendar_event_id),
         amount_paise = coalesce((p_patch ->> 'amount_paise')::integer, b.amount_paise),
         gateway_discount_paise = coalesce((p_patch ->> 'gateway_discount_paise')::integer, b.gateway_discount_paise),
         gateway_offer = coalesce(p_patch ->> 'gateway_offer', b.gateway_offer)
   where b.id = p_id
  returning b.* into moved;

  insert into public.booking_events (booking_id, kind, from_status, to_status, note)
  values (p_id, p_kind, previous, p_to, p_note);

  return next moved;
end;
$$;
