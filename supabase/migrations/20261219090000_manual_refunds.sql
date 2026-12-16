-- Refunds by hand (docs/booking-payments/SKILL.md → Refunds by hand).
--
-- A gateway may refuse refunds (PhonePe gives no refund API to every
-- account), so owners refund on the gateway's own dashboard (or by UPI, bank
-- or cash) and record it here. `refunds` now holds:
--
-- * gateway refunds, as before (`by_hand` false: pending → processed/failed);
-- * refunds done by hand (`by_hand`, processed), with how the money went back
--   (`via`), its reference, the day it was sent (`refunded_on`), a note for
--   the client, and who recorded it (`by_user`, `by_name`);
-- * refunds still to do by hand (`status = 'owed'`, one per payment): when the
--   gateway refuses a refund the site owes (a decline, a cancellation), the
--   booking goes ahead and this row is the owners' task. A refund that settles
--   it records how much of it was owed (`owed_paise`), so removing or lowering
--   that refund puts the money back on the task;
-- * a gateway refund stuck on its way and marked done by hand keeps its row as
--   `failed` with `replaced_by_hand` (its later webhooks are ignored).
--
-- Each refund is for a booking (`booking_id`; online ones also name the
-- payment) or for a plan or credit pack (`subscription_id`). Bookings paid
-- to Siddhesh directly and plans had no refunds before.
--
-- `check_refund_total()` keeps what's owed, on its way and refunded within
-- what was paid. Clients read their own refunds (bookings and plans).
--
-- Past refunds that failed without a record (a request declined, expired or
-- cancelled with a payment already charged, a refund the gateway failed
-- later) become refunds still to do, each noted in the booking's history.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.refunds
  alter column payment_id drop not null,
  add column booking_id uuid references public.bookings (id) on delete cascade,
  add column subscription_id uuid references public.client_subscriptions (id) on delete cascade,
  add column by_hand boolean not null default false,
  add column via text,
  add column reference text,
  add column refunded_on date,
  add column note text,
  add column owed_paise integer not null default 0,
  add column by_user uuid,
  add column by_name text,
  add column replaced_by_hand boolean not null default false;

comment on column public.refunds.booking_id is 'The booking refunded (online ones also have payment_id).';
comment on column public.refunds.subscription_id is 'The plan or credit pack refunded (always by hand).';
comment on column public.refunds.by_hand is 'Done outside the site''s gateway call (owed, or processed by an owner), not a gateway refund.';
comment on column public.refunds.via is 'By hand: how the money went back (gateway = on the gateway''s own dashboard; upi, bank_transfer, cash, card, other).';
comment on column public.refunds.refunded_on is 'By hand: the day the money was sent (India date).';
comment on column public.refunds.owed_paise is 'By hand: how much of this refund settled money the site owed (back on the task if it''s removed).';
comment on column public.refunds.replaced_by_hand is 'A gateway refund stuck on its way that an owner marked done by hand: failed here, later webhooks ignored.';

update public.refunds r set booking_id = p.booking_id from public.payments p where p.id = r.payment_id;

alter table public.refunds drop constraint refunds_status_check;
alter table public.refunds
  add constraint refunds_status_check check (status in ('owed', 'pending', 'processed', 'failed')),
  add constraint refunds_one_target check ((booking_id is null) <> (subscription_id is null)),
  add constraint refunds_payment_is_booking check (payment_id is null or booking_id is not null),
  add constraint refunds_gateway_has_payment check (by_hand or payment_id is not null),
  add constraint refunds_owed_online check (status <> 'owed' or (by_hand and payment_id is not null)),
  add constraint refunds_by_hand_state check (not by_hand or status in ('owed', 'processed')),
  add constraint refunds_by_hand_day check (not (by_hand and status = 'processed') or refunded_on is not null),
  add constraint refunds_via_check check (via in ('gateway', 'upi', 'bank_transfer', 'cash', 'card', 'other')),
  add constraint refunds_reference_check check (char_length(reference) between 1 and 100),
  add constraint refunds_note_check check (char_length(note) <= 400),
  add constraint refunds_owed_paise_check check (owed_paise >= 0 and owed_paise <= amount_paise),
  add constraint refunds_by_name_check check (char_length(by_name) <= 254);

create unique index refunds_one_owed on public.refunds (payment_id) where status = 'owed';
create index refunds_booking_id_idx on public.refunds (booking_id) where booking_id is not null;
create index refunds_subscription_id_idx on public.refunds (subscription_id) where subscription_id is not null;
create index refunds_owed_idx on public.refunds (created_at) where status = 'owed';

-- A gateway refund names its payment; its booking is that payment's.
create or replace function public.fill_refund_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.booking_id is null and new.payment_id is not null then
    select p.booking_id into new.booking_id from public.payments p where p.id = new.payment_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.fill_refund_booking() from public, anon, authenticated;

-- Named to run before `refunds_check_total` (triggers run in name order).
create trigger refunds_a_fill_booking
  before insert on public.refunds
  for each row execute function public.fill_refund_booking();

-- ---------------------------------------------------------------------------
-- Never more back than was paid
-- ---------------------------------------------------------------------------

-- What's owed, on its way and refunded stays within what was paid: the
-- payment's amount (online), the booking's (paid directly) or the plan's.
-- The paid row is locked, so two refunds at once can't both fit.
create or replace function public.check_refund_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  paid integer;
  total bigint;
begin
  -- A failed refund gave nothing back; a held payment released isn't a refund.
  if new.status = 'failed' or new.reason = 'released' then
    return new;
  end if;
  if new.payment_id is not null then
    select p.amount_paise into paid from public.payments p where p.id = new.payment_id for update;
    select coalesce(sum(r.amount_paise), 0) into total from public.refunds r
     where r.payment_id = new.payment_id and r.id <> new.id and r.status in ('owed', 'pending', 'processed') and r.reason <> 'released';
  elsif new.booking_id is not null then
    select b.amount_paise into paid from public.bookings b where b.id = new.booking_id for update;
    select coalesce(sum(r.amount_paise), 0) into total from public.refunds r
     where r.booking_id = new.booking_id and r.payment_id is null and r.id <> new.id and r.status in ('owed', 'pending', 'processed');
  elsif new.subscription_id is not null then
    select s.amount_paise into paid from public.client_subscriptions s where s.id = new.subscription_id for update;
    select coalesce(sum(r.amount_paise), 0) into total from public.refunds r
     where r.subscription_id = new.subscription_id and r.id <> new.id and r.status in ('owed', 'pending', 'processed');
  else
    -- Nothing named: `refunds_one_target` refuses it.
    return new;
  end if;
  if total + new.amount_paise > coalesce(paid, 0) then
    raise exception 'refund_too_much' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_refund_total() from public, anon, authenticated;

create trigger refunds_check_total
  before insert or update of amount_paise, status on public.refunds
  for each row execute function public.check_refund_total();

-- ---------------------------------------------------------------------------
-- Who reads them: owners, and the client of the booking or plan
-- ---------------------------------------------------------------------------

drop policy "Clients see their own refunds; owners see all" on public.refunds;
create policy "Clients see their own refunds; owners see all"
  on public.refunds for select to authenticated
  using (
    (select public.is_owner())
    or exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid()))
    or exists (select 1 from public.client_subscriptions s where s.id = subscription_id and s.email = (select public.my_verified_email()))
  );

-- A plan's history gains its refunds.
alter table public.subscription_events drop constraint subscription_events_kind_check;
alter table public.subscription_events add constraint subscription_events_kind_check
  check (kind in ('granted', 'adjusted', 'extended', 'cancelled', 'payment_details', 'refunded', 'refund_changed', 'refund_removed'));

-- History steps about refunds by hand carry amounts and the owners' reasons:
-- owners only (the team sees no money; a client hears through emails).
drop policy "People see the history of bookings they can see" on public.booking_events;
create policy "People see the history of bookings they can see"
  on public.booking_events for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and (b.user_id = (select auth.uid()) or (select public.is_admin()))
    )
    and (
      kind not in ('refund_owed', 'refund_by_hand', 'refund_by_hand_changed', 'refund_by_hand_removed', 'refund_not_owed')
      or (select public.is_owner())
    )
  );

drop policy "The team reads a subscription's changes" on public.subscription_events;
create policy "The team reads a subscription's changes" on public.subscription_events
  for select to authenticated
  using (
    (select public.is_admin())
    and (kind not in ('refunded', 'refund_changed', 'refund_removed') or (select public.is_owner()))
  );

-- ---------------------------------------------------------------------------
-- Refunds owed before now, never recorded
-- ---------------------------------------------------------------------------

-- A charged payment whose booking didn't go ahead was owed in full: declined
-- or expired, cancelled by the client before it was confirmed, or paid after
-- another session took the time (refund pending with no refund at all). A
-- refund the gateway failed is owed too. What was refunded or is on its way
-- counts against it.
with owed as (
  select p.id as payment_id,
         b.id as booking_id,
         least(p.amount_paise - g.given, greatest(d.promised, g.given + g.failed) - g.given) as amount,
         coalesce(g.failed_reason, case b.status when 'cancelled' then 'client_cancelled' when 'refund_pending' then 'time_taken' else 'declined' end) as reason
    from public.payments p
    join public.bookings b on b.id = p.booking_id
   cross join lateral (
     select coalesce(sum(r.amount_paise) filter (where r.status in ('pending', 'processed') and r.reason <> 'released'), 0) as given,
            coalesce(sum(r.amount_paise) filter (where r.status = 'failed' and r.reason <> 'released'), 0) as failed,
            (array_agg(nullif(r.reason, '') order by r.created_at desc) filter (where r.status = 'failed'))[1] as failed_reason
       from public.refunds r
      where r.payment_id = p.id
   ) g
   cross join lateral (
     select case
              when b.status in ('declined', 'expired') then p.amount_paise
              when b.status = 'refund_pending' and g.given + g.failed = 0 then p.amount_paise
              when b.status = 'cancelled' and exists (
                select 1 from public.booking_events e
                 where e.booking_id = b.id and e.kind = 'cancelled_by_client' and e.from_status = 'awaiting_approval'
              ) then p.amount_paise
              else 0
            end as promised
   ) d
   where p.status = 'captured'
),
added as (
  insert into public.refunds (payment_id, booking_id, amount_paise, status, reason, by_hand)
  select payment_id, booking_id, amount, 'owed', reason, true from owed where amount > 0
  returning booking_id, amount_paise
)
insert into public.booking_events (booking_id, kind, from_status, to_status, note)
select a.booking_id, 'refund_owed', b.status, b.status, 'Found when refunds by hand were added: no refund had gone through.'
  from added a
  join public.bookings b on b.id = a.booking_id;
