-- ---------------------------------------------------------------------------
-- How a plan paid to Siddhesh directly was paid, for invoices.
--
-- Give a plan's "Paid directly" (`paid_by` = 'outside') now takes how the
-- money came (UPI, bank transfer, cash, card, other) and its reference (a UPI
-- transaction id / UTR, a bank reference, a receipt number), like a booking's
-- "Already paid" (`20261123100000_direct_payment_details.sql`). Owners set or
-- correct both later on the plan's page (`set_subscription_direct_payment()`),
-- recorded in its history without the values.
--
-- Money: not readable as columns from the website (no column grant); owners
-- read them through `subscription_direct_payments()`.
-- ---------------------------------------------------------------------------

alter table public.client_subscriptions
  add column paid_via text check (paid_via in ('upi', 'bank_transfer', 'cash', 'card', 'other')),
  add column paid_reference text check (char_length(paid_reference) between 1 and 100),
  add constraint client_subscriptions_direct_payment_outside check ((paid_via is null and paid_reference is null) or paid_by = 'outside');

comment on column public.client_subscriptions.paid_via is 'Paid directly (paid_by = outside): upi, bank_transfer, cash, card or other. Owners read it through subscription_direct_payments().';
comment on column public.client_subscriptions.paid_reference is 'Paid directly: the payment''s reference (UPI transaction id, bank reference, receipt number), for invoices.';

-- The history gains "how it was paid changed".
alter table public.subscription_events drop constraint subscription_events_kind_check;
alter table public.subscription_events add constraint subscription_events_kind_check
  check (kind in ('granted', 'adjusted', 'extended', 'cancelled', 'payment_details'));

-- How some plans paid directly were paid: owners only.
create or replace function public.subscription_direct_payments(p_ids uuid[])
returns table (id uuid, paid_via text, paid_reference text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.paid_via, s.paid_reference
  from public.client_subscriptions s
  where s.id = any (p_ids)
    and s.paid_by = 'outside'
    and public.is_owner();
$$;

revoke execute on function public.subscription_direct_payments(uuid[]) from public, anon;
grant execute on function public.subscription_direct_payments(uuid[]) to authenticated;

-- Sets or corrects how a plan paid directly was paid and its reference
-- (trimmed, single spaces, at most 100 characters; empty is none). Owners
-- only; nothing changed, nothing recorded.
create or replace function public.set_subscription_direct_payment(p_id uuid, p_method text, p_reference text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.client_subscriptions;
  method text := nullif(trim(coalesce(p_method, '')), '');
  reference text := nullif(left(regexp_replace(trim(coalesce(p_reference, '')), '\s+', ' ', 'g'), 100), '');
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into s from public.client_subscriptions where id = p_id for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.paid_by <> 'outside' then
    raise exception 'not_direct' using errcode = '22023';
  end if;
  if method is not null and method not in ('upi', 'bank_transfer', 'cash', 'card', 'other') then
    raise exception 'bad_method' using errcode = '22023';
  end if;
  if s.paid_via is not distinct from method and s.paid_reference is not distinct from reference then
    return;
  end if;
  update public.client_subscriptions set paid_via = method, paid_reference = reference where id = s.id;
  insert into public.subscription_events (subscription_id, kind, by_user, by_name)
  values (s.id, 'payment_details', auth.uid(), public.team_name());
end;
$$;

revoke execute on function public.set_subscription_direct_payment(uuid, text, text) from public, anon;
grant execute on function public.set_subscription_direct_payment(uuid, text, text) to authenticated;
