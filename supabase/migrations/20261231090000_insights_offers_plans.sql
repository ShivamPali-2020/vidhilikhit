-- Insights Step 3, part 3: the Offers & plans tab in the command centre's style
-- (docs/dashboard/insights-step-3-plan.md), and reviews and kundlis on the
-- Website tab.
--
-- * Offers (bookings that went through, made in the period): each offer's uses,
--   free requests (nothing to pay), new clients won (the offer was on the
--   client's first booking that went through), and for owners the discount
--   given and the money its bookings brought in (the ledger, after refunds).
--   Totals for the period before, for the change.
-- * Codes typed on the booking page: visitors a day who tried one, whose code
--   worked, whose didn't (from the daily totals, kept 5 years).
-- * Plans: running and ending soon, started, renewals (of the plans that ended
--   in the period, how many clients started another by 30 days after), credits,
--   payment links, plan checkouts, plan money (owners).
-- * The team's own emails are left out of all of it, as everywhere in Insights.
-- * `insights_client_rows()` gains `ending` (an active plan or pack ending in
--   the next 30 days, with its name and end).
-- * `insights_website_extras()`: reviews and saved kundlis, for the Website tab.
-- * `insights_plans()` is replaced (same name, so the page loads it as before;
--   the old answer's `offers`, `marketing`, `reviews` and `kundlis` are gone).

-- ---------------------------------------------------------------------------
-- Offers: what each did in a stretch of time
-- ---------------------------------------------------------------------------

create or replace function public.offer_results(p_from timestamptz, p_to timestamptz)
returns table (id uuid, name text, code text, uses integer, free integer, new_clients integer, discount bigint, paise bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with firsts as (
    select distinct on (b.contact_email) b.id
      from public.bookings b
     where public.went_through(b.status)
     order by b.contact_email, b.created_at, b.id
  ),
  used as (
    select b.id, b.offer_id, b.amount_paise, b.offer_discount_paise, exists (select 1 from firsts f where f.id = b.id) as first
      from public.bookings b
     where b.offer_id is not null and public.went_through(b.status) and b.created_at >= p_from and b.created_at < p_to
       and not public.is_team_email(b.contact_email)
  )
  select o.id, o.name, o.code,
         count(*)::integer,
         (count(*) filter (where u.amount_paise = 0))::integer,
         (count(*) filter (where u.first))::integer,
         sum(u.offer_discount_paise)::bigint,
         coalesce((select sum(l.paise) from public.money_ledger l where l.booking_id in (select x.id from used x where x.offer_id = o.id)), 0)::bigint
    from used u join public.offers o on o.id = u.offer_id
   group by o.id, o.name, o.code;
$$;

revoke execute on function public.offer_results(timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Insights → Offers & plans
-- ---------------------------------------------------------------------------

create or replace function public.insights_plans(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  d_from date := (p_from at time zone 'Asia/Kolkata')::date;
  d_last date := public.ist_last_day(p_to);
begin
  perform public.insights_check(p_from, p_to);
  return (
    with now_offers as (select * from public.offer_results(p_from, p_to)),
    before_offers as (select * from public.offer_results(p_prev_from, p_prev_to)),
    subs as (
      select s.*,
             (select coalesce(sum((l ->> 'credits')::integer), 0) from jsonb_array_elements(s.snapshot -> 'lines') l)
             + coalesce((select sum(e.credits) from public.subscription_events e where e.subscription_id = s.id and e.kind = 'adjusted'), 0) as credits,
             (select count(*) from public.bookings b where b.subscription_id = s.id and b.status in ('confirmed', 'completed', 'no_show')) as used
        from public.client_subscriptions s
       where not public.is_team_email(s.email)
    ),
    ended as (
      select s.* from subs s where s.status = 'active' and s.ends_at >= p_from and s.ends_at < least(p_to, now())
    ),
    orders as (
      select o.* from public.plan_orders o where o.created_at >= p_from and o.created_at < p_to and not public.is_team_email(o.email)
    ),
    codes as (
      select coalesce(sum((d.steps ->> 'code')::integer), 0) as tried,
             coalesce(sum((d.steps ->> 'code_ok')::integer), 0) as worked,
             coalesce(sum((d.steps ->> 'code_bad')::integer), 0) as failed
        from public.site_days d where d.day >= d_from and d.day <= d_last
    )
    select jsonb_build_object(
      'offers', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', o.id, 'name', o.name, 'code', o.code, 'uses', o.uses, 'free', o.free, 'newClients', o.new_clients,
                 'discount', case when owner then o.discount end, 'paise', case when owner then o.paise end)
               order by case when owner then o.paise else 0 end desc, o.uses desc, o.name)
          from now_offers o
      ), '[]'::jsonb),
      'totals', jsonb_build_object(
        'now', (select jsonb_build_object('uses', coalesce(sum(uses), 0), 'free', coalesce(sum(free), 0), 'newClients', coalesce(sum(new_clients), 0),
                                          'discount', case when owner then coalesce(sum(discount), 0) end, 'paise', case when owner then coalesce(sum(paise), 0) end)
                  from now_offers),
        'before', (select jsonb_build_object('uses', coalesce(sum(uses), 0), 'free', coalesce(sum(free), 0), 'newClients', coalesce(sum(new_clients), 0),
                                             'discount', case when owner then coalesce(sum(discount), 0) end, 'paise', case when owner then coalesce(sum(paise), 0) end)
                     from before_offers)
      ),
      'codes', (select jsonb_build_object('tried', tried, 'worked', worked, 'failed', failed) from codes),
      'plans', jsonb_build_object(
        'active', jsonb_build_object(
          'plans', (select count(*) from subs where kind = 'plan' and status = 'active' and starts_at <= now() and ends_at > now()),
          'packs', (select count(*) from subs where kind = 'credits' and status = 'active' and starts_at <= now() and ends_at > now())
        ),
        'endingSoon', (select count(*) from subs where status = 'active' and starts_at <= now() and ends_at > now() and ends_at <= now() + interval '30 days'),
        'started', jsonb_build_object(
          'plans', (select count(*) from subs where kind = 'plan' and created_at >= p_from and created_at < p_to),
          'packs', (select count(*) from subs where kind = 'credits' and created_at >= p_from and created_at < p_to),
          'bought', (select count(*) from subs where source = 'purchased' and created_at >= p_from and created_at < p_to),
          'free', (select count(*) from subs where paid_by = 'free' and created_at >= p_from and created_at < p_to)
        ),
        'renewals', jsonb_build_object(
          'ended', (select count(*) from ended),
          'renewed', (select count(*) from ended e
                       where exists (select 1 from subs n where n.email = e.email and n.id <> e.id and n.created_at > e.created_at
                                       and n.created_at < e.ends_at + interval '30 days'))
        ),
        'credits', jsonb_build_object(
          'given', (select coalesce(sum(credits), 0) from subs where created_at >= p_from and created_at < p_to),
          'used', (select count(*) from public.bookings b where b.paid_by = 'subscription' and b.status in ('confirmed', 'completed', 'no_show')
                     and b.starts_at >= p_from and b.starts_at < p_to and not public.is_team_email(b.contact_email)),
          'unused', (select coalesce(sum(greatest(credits - used, 0)), 0) from subs where ends_at >= p_from and ends_at < p_to and ends_at <= now())
        ),
        'links', jsonb_build_object(
          'sent', (select count(*) from orders o where o.kind = 'credits' and o.pay_by is not null),
          'paid', (select count(*) from orders o where o.kind = 'credits' and o.pay_by is not null and o.status = 'paid'),
          'expired', (select count(*) from orders o where o.kind = 'credits' and o.pay_by is not null and o.status in ('created', 'failed') and o.pay_by <= now()),
          'waiting', (select count(*) from orders o where o.kind = 'credits' and o.pay_by is not null and o.status in ('created', 'failed') and o.pay_by > now())
        ),
        'checkouts', jsonb_build_object(
          'started', (select count(*) from orders o where o.kind = 'plan'),
          'paid', (select count(*) from orders o where o.kind = 'plan' and o.status = 'paid')
        ),
        'paise', case when owner then (select coalesce(sum(amount_paise), 0) from subs where paid_by in ('online', 'outside') and created_at >= p_from and created_at < p_to) end
      )
    )
  );
end;
$$;

revoke execute on function public.insights_plans(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.insights_plans(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Website tab: reviews and saved kundlis
-- ---------------------------------------------------------------------------

create or replace function public.insights_website_extras(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  return jsonb_build_object(
    'reviews', jsonb_build_object(
      'received', (select count(*) from public.reviews r where r.source = 'client' and r.created_at >= p_from and r.created_at < p_to),
      'shown', (select count(*) from public.reviews r where r.status = 'approved')
    ),
    'kundlis', (select count(*) from public.saved_kundlis k where k.created_at >= p_from and k.created_at < p_to)
  );
end;
$$;

revoke execute on function public.insights_website_extras(timestamptz, timestamptz) from public, anon;
grant execute on function public.insights_website_extras(timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- The clients behind a number: adds `ending`
-- ---------------------------------------------------------------------------

-- As in 20261230090000_insights_clients.sql, plus `ending`: clients whose
-- active plan or pack ends in the next 30 days, soonest first, each with
-- `planName` and `planEndsAt` (null in the other lists).
create or replace function public.insights_client_rows(
  p_list text,
  p_from timestamptz,
  p_to timestamptz,
  p_month date default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  at_end timestamptz := least(p_to, now());
  size integer := least(greatest(coalesce(p_limit, 50), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.insights_check(p_from, p_to);
  if p_list not in ('new', 'returning', 'drifting', 'lapsed', 'loyal', 'onPlan', 'cohort', 'ending') then
    raise exception 'unknown list' using errcode = '22023';
  end if;
  if p_list = 'cohort' and p_month is null then
    raise exception 'which month' using errcode = '22023';
  end if;

  return (
    with facts as (
      select * from public.client_facts(case when p_list in ('new', 'returning', 'drifting', 'lapsed') then at_end else now() end)
    ),
    ending as (
      select distinct on (s.email) s.email, coalesce(s.snapshot -> 'name' ->> 'en', '') as plan_name, s.ends_at
        from public.client_subscriptions s
       where p_list = 'ending' and s.status = 'active' and s.starts_at <= now() and s.ends_at > now() and s.ends_at <= now() + interval '30 days'
         and not public.is_team_email(s.email)
       order by s.email, s.ends_at
    ),
    picked as (
      select coalesce(f.email, e.email) as email, f.name, f.phone, f.first_at, f.back_at, f.last_seen, f.ahead_at, coalesce(f.held, 0) as held,
             e.plan_name, e.ends_at as plan_ends_at
        from facts f
        full join (
          select x as email, null::text as plan_name, null::timestamptz as ends_at from public.loyal_email_set() x where p_list = 'loyal' and not public.is_team_email(x)
          union
          select x, null, null from public.on_plan_emails() x where p_list = 'onPlan'
          union
          select n.email, n.plan_name, n.ends_at from ending n
        ) e on e.email = f.email
       where case
               when p_list in ('new', 'returning', 'drifting', 'lapsed') then f.email is not null and public.client_stage(f.first_at, f.last_seen, f.ahead_at, at_end, p_from) = p_list
               when p_list = 'cohort' then (date_trunc('month', f.first_at at time zone 'Asia/Kolkata'))::date = p_month
               else e.email is not null
             end
    ),
    page as (
      select * from picked
       order by case when p_list = 'ending' then plan_ends_at end asc nulls last,
                case when p_list in ('new', 'cohort') then first_at when p_list = 'ending' then null else last_seen end desc nulls last, email
       limit size offset skip
    )
    select jsonb_build_object(
      'total', (select count(*) from picked),
      'subscribed', (select count(*) from picked p join public.email_subscribers s on s.email = p.email where s.subscribed),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'email', p.email,
                 'name', coalesce(nullif(btrim(pr.full_name), ''), p.name, ''),
                 'phone', coalesce(nullif(btrim(pr.phone), ''), p.phone),
                 'firstAt', p.first_at, 'backAt', p.back_at, 'lastSeen', p.last_seen, 'aheadAt', p.ahead_at, 'sessions', p.held,
                 'subscribed', coalesce(s.subscribed, false),
                 'planName', p.plan_name, 'planEndsAt', p.plan_ends_at,
                 'paise', case when owner then (select coalesce(sum(l.paise), 0) from public.money_ledger l where l.email = p.email) end
               ) order by case when p_list = 'ending' then p.plan_ends_at end asc nulls last,
                          case when p_list in ('new', 'cohort') then p.first_at when p_list = 'ending' then null else p.last_seen end desc nulls last, p.email)
          from page p
          left join lateral (select f.full_name, f.phone from public.profiles f where f.email = p.email limit 1) pr on true
          left join public.email_subscribers s on s.email = p.email
      ), '[]'::jsonb)
    )
  );
end;
$$;
