-- Bookings made in the dashboard, and owners managing owners
-- (docs/booking-payments/SKILL.md, docs/dashboard/SKILL.md).
--
-- * bookings.made_by: the admin who made the booking for a client (a call or a
--   WhatsApp message); null when the client booked on the website.
-- * bookings.paid_by: online (Razorpay: the booking page, or the payment link
--   Siddhesh sends), outside (paid to Siddhesh directly, UPI or cash) or free.
--   Only online payments can be refunded through the site.
-- * set_owner(): an owner makes a team member an owner, or one steps back to
--   admin, never leaving the team without an owner.

alter table public.bookings
  add column made_by uuid references auth.users (id) on delete set null,
  add column paid_by text not null default 'online' check (paid_by in ('online', 'outside', 'free'));

comment on column public.bookings.made_by is
  'The admin who made this booking in the dashboard; null when the client booked on the website.';
comment on column public.bookings.paid_by is
  'online: Razorpay (booking page or payment link); outside: paid to Siddhesh directly (UPI, cash); free: no charge.';

-- Payment links Siddhesh is waiting on (made in the dashboard, not paid yet).
create index bookings_made_held_idx on public.bookings (hold_expires_at) where status = 'held' and made_by is not null;

-- ---------------------------------------------------------------------------
-- Owners
-- ---------------------------------------------------------------------------

-- Makes `p_email` an owner (true) or an admin (false). Only an owner may, and
-- the last owner can't step back. Owners are locked first, so two owners
-- stepping back at the same moment can't leave none.
create or replace function public.set_owner(p_email text, p_owner boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text;
  current_owner boolean;
begin
  if not public.is_owner() then
    raise exception 'Only an owner can change who the owners are' using errcode = '42501';
  end if;
  perform 1 from public.admin_emails where is_owner for update;
  select a.email, a.is_owner into target_email, current_owner
    from public.admin_emails a
   where a.email = lower(btrim(p_email))
   for update;
  if target_email is null then
    raise exception 'That email is not on the team' using errcode = 'P0002';
  end if;
  if current_owner = p_owner then
    return;
  end if;
  if not p_owner and (select count(*) from public.admin_emails where is_owner) <= 1 then
    raise exception 'The team needs at least one owner' using errcode = 'P0001';
  end if;
  update public.admin_emails set is_owner = p_owner where email = target_email;
end;
$$;

revoke execute on function public.set_owner(text, boolean) from public, anon;
grant execute on function public.set_owner(text, boolean) to authenticated;
