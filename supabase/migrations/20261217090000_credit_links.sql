-- Payment links for credits (docs/subscriptions/SKILL.md → Credit packs →
-- Payment link). Siddhesh (owners) gives a client credits that become theirs
-- only once paid: a `plan_orders` row of kind 'credits' (no plan behind it)
-- with a time to pay by (`pay_by`), who made it, and his note. The client
-- pays on the public page `/[lang]/plans/pay/?id=`; the payment (the payment
-- window or the gateway's webhook, whichever first) turns the order into a
-- credit pack, exactly like a plan bought online. Unpaid by `pay_by`, the
-- link has expired (worked out when read, so nothing has to sweep it);
-- Siddhesh can also cancel it. Still touched only by the backend; owners read
-- a client's links through `dashboard_credit_links()`.
-- ---------------------------------------------------------------------------

alter table public.plan_orders
  add column kind text not null default 'plan' check (kind in ('plan', 'credits')),
  -- A payment link's deadline; null for a plan bought on the website.
  add column pay_by timestamptz,
  add column made_by uuid references auth.users (id) on delete set null,
  add column made_by_name text,
  add column note text check (char_length(note) <= 500),
  -- A gateway whose payment page is given once (PhonePe, an hour at most): the kept page.
  add column checkout_url text,
  add column checkout_expires_at timestamptz,
  add constraint plan_orders_credits_no_plan check (kind = 'plan' or plan_id is null),
  add constraint plan_orders_link_is_credits check (pay_by is null or kind = 'credits');

-- Siddhesh can cancel a link that hasn't been paid.
alter table public.plan_orders drop constraint plan_orders_status_check;
alter table public.plan_orders add constraint plan_orders_status_check check (status in ('created', 'paid', 'failed', 'cancelled'));

comment on column public.plan_orders.pay_by is 'A payment link for credits: pay by this time (then it has expired). Null for a plan bought on the website.';

-- A client's payment links still to pay, or ended in the last 14 days (paid
-- ones are their credit packs, listed with the rest). Owners only: they hold
-- amounts. `state`: waiting (can be paid), expired, cancelled.
create or replace function public.dashboard_credit_links(p_email text)
returns table (
  id uuid,
  email text,
  contact_name text,
  contact_phone text,
  locale text,
  snapshot jsonb,
  starts_at timestamptz,
  ends_at timestamptz,
  amount_paise integer,
  pay_by timestamptz,
  state text,
  created_at timestamptz,
  made_by_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.email, o.contact_name, o.contact_phone, o.locale, o.snapshot, o.starts_at, o.ends_at, o.amount_paise, o.pay_by,
    case when o.status = 'cancelled' then 'cancelled' when o.pay_by <= now() then 'expired' else 'waiting' end,
    o.created_at, o.made_by_name
  from public.plan_orders o
  where public.is_owner()
    and o.email = lower(trim(p_email))
    and o.kind = 'credits'
    and o.pay_by is not null
    and o.status <> 'paid'
    and o.pay_by > now() - interval '14 days'
  order by o.created_at desc
  limit 20;
$$;

revoke execute on function public.dashboard_credit_links(text) from public, anon;
grant execute on function public.dashboard_credit_links(text) to authenticated;
