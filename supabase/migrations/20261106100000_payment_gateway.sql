-- The payment gateway new orders use, chosen by an owner in the dashboard's
-- Settings (docs/booking-payments/SKILL.md → Payment providers): Razorpay
-- (holds the money until Siddhesh confirms) or Cashfree (charges at once).
-- Backend only: the dashboard reads and changes it through the backend,
-- which knows which gateways have their keys. With no row, the
-- `PAYMENT_PROVIDER` secret decides. Every payment keeps the gateway it was
-- made with (`payments.provider`), so switching never strands one.

create table public.payment_settings (
  id boolean primary key default true check (id),
  provider text not null check (provider in ('razorpay', 'cashfree')),
  -- The owner who chose it (their email), and when.
  changed_by text check (char_length(changed_by) <= 254),
  changed_at timestamptz not null default now()
);

comment on table public.payment_settings is
  'The payment gateway new orders use (one row), chosen by an owner in Settings. Backend only.';

alter table public.payment_settings enable row level security;
revoke all on table public.payment_settings from anon, authenticated;
