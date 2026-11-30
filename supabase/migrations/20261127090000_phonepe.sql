-- PhonePe as a third payment gateway (docs/booking-payments/SKILL.md → PhonePe).
--
-- 1. Owners can choose it in Settings → Online payments.
-- 2. A PhonePe order is paid on PhonePe's own page (its iframe opens it), and
--    PhonePe can't give that page's address again later. The backend keeps it
--    with the payment, with when the order stops taking payments (at most an
--    hour after it's made), so a payment link opened later reopens the same
--    order, or a new one once it has run out.
-- 3. The website's build reads which gateway new orders use (the gateway's id
--    only, nothing secret), so the footer and the pay step can name it.

alter table public.payment_settings drop constraint payment_settings_provider_check;
alter table public.payment_settings
  add constraint payment_settings_provider_check check (provider in ('razorpay', 'cashfree', 'phonepe'));

alter table public.payments
  add column checkout_url text check (checkout_url ~ '^https://' and char_length(checkout_url) <= 2048),
  add column checkout_expires_at timestamptz;

comment on column public.payments.checkout_url is
  'The gateway''s own payment page for this order, when the gateway can''t give it again (PhonePe). Backend only.';
comment on column public.payments.checkout_expires_at is
  'When the gateway stops taking payments for this order (PhonePe: at most an hour after it''s made).';

-- The gateway new orders use, for the website's build (null: the backend's
-- `PAYMENT_PROVIDER` secret decides, so the website names none).
create or replace function public.current_payment_gateway()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.provider from public.payment_settings s limit 1;
$$;

revoke execute on function public.current_payment_gateway() from public;
grant execute on function public.current_payment_gateway() to anon, authenticated, service_role;
