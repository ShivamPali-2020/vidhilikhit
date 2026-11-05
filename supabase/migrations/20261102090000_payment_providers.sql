-- Payment gateways as plug-ins (docs/booking-payments/SKILL.md → Payment providers).
--
-- Payments and refunds no longer name Razorpay in their columns: each payment
-- records the gateway it was made with (`provider`, 'razorpay' for every
-- payment so far), and its ids are that gateway's. A later gateway can sit
-- beside Razorpay: orders already made keep theirs until they settle.

alter table public.payments rename column razorpay_order_id to provider_order_id;
alter table public.payments rename column razorpay_payment_id to provider_payment_id;
alter table public.payments
  add column provider text not null default 'razorpay' check (provider ~ '^[a-z][a-z0-9_]{1,19}$');

alter table public.payments rename constraint payments_razorpay_order_id_check to payments_provider_order_id_check;
alter table public.payments rename constraint payments_razorpay_payment_id_check to payments_provider_payment_id_check;

-- Ids are unique within a gateway (two gateways may happen to use the same id).
alter table public.payments drop constraint payments_razorpay_order_id_key;
alter table public.payments drop constraint payments_razorpay_payment_id_key;
alter table public.payments add constraint payments_provider_order_id_key unique (provider, provider_order_id);
alter table public.payments add constraint payments_provider_payment_id_key unique (provider, provider_payment_id);

comment on column public.payments.provider is 'The payment gateway the order was made with (backend: supabase/functions/_shared/payments/).';

alter table public.refunds rename column razorpay_refund_id to provider_refund_id;
alter table public.refunds rename constraint refunds_razorpay_refund_id_check to refunds_provider_refund_id_check;
alter table public.refunds rename constraint refunds_razorpay_refund_id_key to refunds_provider_refund_id_key;
