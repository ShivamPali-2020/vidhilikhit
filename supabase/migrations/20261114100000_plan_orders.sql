-- Online plan purchases (docs/subscriptions/SKILL.md → Buying a plan online).
-- A `plan_orders` row holds a purchase intent while the client pays the gateway:
-- the plan as a snapshot, the buyer's email and contact, the dates (renewal-aware)
-- and the amount. On a successful payment the backend turns it into a
-- `client_subscriptions` row (source 'purchased', paid_by 'online') and marks the
-- order paid. Touched only by the backend (service role), so RLS denies everyone
-- else.

create table public.plan_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  plan_id uuid references public.subscription_plans (id) on delete set null,
  -- The plan as it was at purchase, so later edits to the plan never change what was bought.
  snapshot jsonb not null,
  email text not null,
  contact_name text not null default '',
  contact_phone text not null default '',
  locale text not null default 'en',
  -- When the bought plan runs (a renewal starts the day after the current one ends).
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  amount_paise integer not null check (amount_paise >= 0),
  provider text not null,
  provider_order_id text not null,
  provider_payment_id text,
  -- created → paid (a subscription was made) or failed.
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  subscription_id uuid references public.client_subscriptions (id) on delete set null,
  marketing boolean not null default false,
  unique (provider, provider_order_id)
);

create index plan_orders_email_idx on public.plan_orders (email, created_at desc);

alter table public.plan_orders enable row level security;
-- No policies: only the backend (service role, which bypasses RLS) reads or writes these.
