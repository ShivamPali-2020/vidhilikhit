-- ---------------------------------------------------------------------------
-- How a booking paid to Siddhesh directly was paid, for invoices.
--
-- New booking's "Already paid" (`paid_by` = 'outside') now asks how the money
-- came (UPI, bank transfer, cash, card, other) and its reference (a UPI
-- transaction id / UTR, a bank reference, a receipt number). Owners can set or
-- correct both later on the booking's page (`POST /admin/bookings/:id/direct-payment`).
--
-- Like the amount, they're money: not readable as columns from the website
-- (no column grant); owners read them through `booking_direct_payments()`.
-- Only the backend writes them.
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column paid_via text check (paid_via in ('upi', 'bank_transfer', 'cash', 'card', 'other')),
  add column paid_reference text check (char_length(paid_reference) between 1 and 100),
  add constraint bookings_direct_payment_outside check ((paid_via is null and paid_reference is null) or paid_by = 'outside');

comment on column public.bookings.paid_via is 'Paid directly (paid_by = outside): upi, bank_transfer, cash, card or other. Owners read it through booking_direct_payments().';
comment on column public.bookings.paid_reference is 'Paid directly: the payment''s reference (UPI transaction id, bank reference, receipt number), for invoices.';

-- How some bookings paid directly were paid: owners only (team members and
-- clients get nothing, like the amounts' money details).
create or replace function public.booking_direct_payments(p_ids uuid[])
returns table (id uuid, paid_via text, paid_reference text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.paid_via, b.paid_reference
  from public.bookings b
  where b.id = any (p_ids)
    and b.paid_by = 'outside'
    and public.is_owner();
$$;

revoke execute on function public.booking_direct_payments(uuid[]) from public, anon;
grant execute on function public.booking_direct_payments(uuid[]) to authenticated;
