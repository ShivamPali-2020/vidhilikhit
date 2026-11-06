-- Offer details on each booking (docs/offers/SKILL.md)
--
-- What 20261107090000_offers.sql keeps is the offer's name and what it took
-- off. A booking now also keeps the whole of each offer, for owners:
-- * offer_details: Siddhesh's offer as it was when booked (kind, code, who it
--   was for, its terms, what it took off), so later edits change nothing;
-- * gateway_offer_details: an offer the payment gateway applied at its own
--   checkout, as the gateway reported it (its id, code, title, description,
--   kind, what it took off and any cashback). A cashback offer takes nothing
--   off the payment, so it's recorded even when the amount didn't change.
-- Both are money facts: not readable as columns (like amount_paise); owners
-- and the booking's client read them through booking_amounts().

alter table public.bookings
  add column offer_details jsonb check (offer_details is null or (jsonb_typeof(offer_details) = 'object' and pg_column_size(offer_details) <= 2000)),
  add column gateway_offer_details jsonb check (gateway_offer_details is null or (jsonb_typeof(gateway_offer_details) = 'object' and pg_column_size(gateway_offer_details) <= 2000));

comment on column public.bookings.offer_details is
  'Siddhesh''s offer as it was when booked: name, kind, code, audience, discount terms, discountPaise.';
comment on column public.bookings.gateway_offer_details is
  'An offer at the payment gateway, as it reported it: provider, id, code, title, description, type, discountPaise, cashbackPaise.';

alter table public.payments
  add column gateway_offer_details jsonb check (gateway_offer_details is null or (jsonb_typeof(gateway_offer_details) = 'object' and pg_column_size(gateway_offer_details) <= 2000));

comment on column public.payments.gateway_offer_details is
  'The gateway''s offer on this payment, as it reported it (see bookings.gateway_offer_details).';

-- ---------------------------------------------------------------------------
-- booking_amounts(): the offers' details too
-- ---------------------------------------------------------------------------

drop function public.booking_amounts(uuid[]);
create function public.booking_amounts(p_ids uuid[])
returns table (
  id uuid,
  amount_paise integer,
  list_price_paise integer,
  offer_discount_paise integer,
  gateway_discount_paise integer,
  offer_details jsonb,
  gateway_offer_details jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.amount_paise, b.list_price_paise, b.offer_discount_paise, b.gateway_discount_paise, b.offer_details, b.gateway_offer_details
  from public.bookings b
  where b.id = any (p_ids)
    and (b.user_id = (select auth.uid()) or public.is_owner());
$$;

revoke execute on function public.booking_amounts(uuid[]) from public, anon;
grant execute on function public.booking_amounts(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- move_booking(): also the gateway offer's details
-- ---------------------------------------------------------------------------

-- As in 20261107090000_offers.sql, and `p_patch` may also set
-- gateway_offer_details (a JSON object).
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
         gateway_offer = coalesce(p_patch ->> 'gateway_offer', b.gateway_offer),
         gateway_offer_details = case
           when jsonb_typeof(p_patch -> 'gateway_offer_details') = 'object' then p_patch -> 'gateway_offer_details'
           else b.gateway_offer_details
         end
   where b.id = p_id
  returning b.* into moved;

  insert into public.booking_events (booking_id, kind, from_status, to_status, note)
  values (p_id, p_kind, previous, p_to, p_note);

  return next moved;
end;
$$;
