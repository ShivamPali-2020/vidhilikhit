-- Credits given without a plan (docs/subscriptions/SKILL.md → Credit packs).
--
-- A credit pack is a client's subscription with no plan behind it
-- (`kind = 'credits'`, `plan_id` null): its snapshot holds the label (or
-- "Session credits"), the lines and the dates Siddhesh chose. Everything that
-- works on a subscription works on it unchanged: the credit check on
-- bookings, the team's changes, cancelling, the expiry emails.
--
-- * client_subscriptions.kind: 'plan' (as before) or 'credits'; readable like
--   the other columns.
-- * dashboard_subscriptions(): also says which kind each row is, for the
--   Plans page's Credits mark.

alter table public.client_subscriptions
  add column kind text not null default 'plan' check (kind in ('plan', 'credits'));

-- A credit pack never names a plan.
alter table public.client_subscriptions
  add constraint client_subscriptions_credits_no_plan check (kind = 'plan' or plan_id is null);

comment on column public.client_subscriptions.kind is
  'plan: a plan given or bought (plan_id while the plan exists). credits: credits given without a plan (a credit pack).';

grant select (kind) on table public.client_subscriptions to authenticated;

-- The list's return type changes, so it's made again.
drop function public.dashboard_subscriptions(text, text, integer, integer);

create function public.dashboard_subscriptions(
  p_tab text default 'active',
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  contact_name text,
  plan_name text,
  kind text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  source text,
  paid_by text,
  created_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with chosen as (
    select s.*, s.snapshot -> 'name' ->> 'en' as plan_name
      from public.client_subscriptions s
     where public.is_admin()
       and case
             when public.contains_pattern(p_query) is not null then
               lower(s.contact_name || ' ' || s.email || ' ' || coalesce(s.snapshot -> 'name' ->> 'en', '')) like public.contains_pattern(p_query)
             when p_tab = 'active' then s.status = 'active' and s.ends_at > now()
             when p_tab = 'ending' then s.status = 'active' and s.ends_at > now() and s.ends_at <= now() + interval '30 days'
             when p_tab = 'ended' then s.status = 'cancelled' or s.ends_at <= now()
             else false
           end
  )
  select c.id, c.email, c.contact_name, c.plan_name, c.kind, c.starts_at, c.ends_at, c.status, c.source, c.paid_by, c.created_at, count(*) over ()
    from chosen c
   order by
     case when p_tab in ('active', 'ending') and public.contains_pattern(p_query) is null then c.ends_at end asc,
     c.created_at desc,
     c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.dashboard_subscriptions(text, text, integer, integer) from public, anon;
grant execute on function public.dashboard_subscriptions(text, text, integer, integer) to authenticated;
