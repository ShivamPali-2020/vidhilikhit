-- Insights Step 2, part 7: Payments in the command centre's style
-- (docs/dashboard/SKILL.md → Insights → Payments).
--
-- `insights_payments` gains what the restyled tab needs:
--   * `seriesBefore`: problems per bucket in the period before (the ghost line);
--   * `gateways[].paid` and `methods[].paid`: payments that went through with
--     each gateway and method, so each shows its own failure rate;
-- and, like every Step 2 number, leaves out the team's own tests: tries,
-- payments and plan orders whose email is on the team (`is_team_email`).
-- `insights_payment_problems` leaves them out too. The monthly totals kept
-- after 13 months (`payment_failure_months`) have no email, so `older` stays
-- as it was.
--
-- The old Overview, Bookings, Money and Website tabs are gone from the
-- dashboard (their numbers live in Pulse, Consultations, Revenue and the new
-- Website tab), so their functions and the helpers only they used go too.

drop function if exists public.insights_overview(timestamptz, timestamptz, timestamptz, timestamptz, text);
drop function if exists public.insights_bookings(timestamptz, timestamptz, timestamptz, timestamptz, text);
drop function if exists public.insights_money(timestamptz, timestamptz, timestamptz, timestamptz, text);
drop function if exists public.insights_website(timestamptz, timestamptz, timestamptz, timestamptz, text);
drop function if exists public.insights_headline(timestamptz, timestamptz, boolean);
drop function if exists public.insights_money_parts(timestamptz, timestamptz);
drop function if exists public.insights_money_total(timestamptz, timestamptz);

-- Failed tries, closed windows, windows that didn't open, and payments that
-- went through (bookings' and plan orders'), not the team's.
create or replace function public.insights_payment_counts(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'errors', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'error' and not public.is_team_email(f.email)),
    'dropped', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'dropped' and not public.is_team_email(f.email)),
    'notOpened', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind = 'not_opened' and not public.is_team_email(f.email)),
    'paid', (select count(*) from public.payments p join public.bookings b on b.id = p.booking_id
              where p.status in ('authorized', 'captured', 'refunded')
                and coalesce(p.authorized_at, p.captured_at, p.created_at) >= p_from and coalesce(p.authorized_at, p.captured_at, p.created_at) < p_to
                and not public.is_team_email(b.contact_email))
          + (select count(*) from public.plan_orders o where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to and not public.is_team_email(o.email))
  );
$$;

revoke execute on function public.insights_payment_counts(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_payments(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  return (
    with tries as (
      select f.* from public.payment_failures f where f.at >= p_from and f.at < p_to and not public.is_team_email(f.email)
    ),
    tries_before as (
      select f.at from public.payment_failures f where f.at >= p_prev_from and f.at < p_prev_to and not public.is_team_email(f.email)
    ),
    subjects as (
      select t.booking_id, t.plan_order_id, public.payment_outcome(t.booking_id, t.plan_order_id) as outcome
        from tries t group by t.booking_id, t.plan_order_id
    ),
    -- Every payment that went through in the period: its gateway, method and failed tries before it.
    went as (
      select p.provider, lower(coalesce(nullif(p.method, ''), 'unknown')) as method,
             (select count(*) from public.payment_failures f where f.booking_id = p.booking_id and f.kind = 'error') as failed
        from public.payments p join public.bookings b on b.id = p.booking_id
       where p.status in ('authorized', 'captured', 'refunded')
         and coalesce(p.authorized_at, p.captured_at, p.created_at) >= p_from and coalesce(p.authorized_at, p.captured_at, p.created_at) < p_to
         and not public.is_team_email(b.contact_email)
      union all
      select o.provider, null,
             (select count(*) from public.payment_failures f where f.plan_order_id = o.id and f.kind = 'error')
        from public.plan_orders o
       where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to and not public.is_team_email(o.email)
    ),
    gateway_keys as (
      select coalesce(nullif(provider, ''), 'unknown') as key from tries
      union
      select coalesce(nullif(provider, ''), 'unknown') from went
    ),
    method_keys as (
      select lower(coalesce(method, 'unknown')) as key from tries where kind = 'error'
      union
      select method from went where method is not null
    )
    select jsonb_build_object(
      'now', public.insights_payment_counts(p_from, p_to),
      'before', public.insights_payment_counts(p_prev_from, p_prev_to),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened) order by s.bucket)
          from (select public.insights_bucket(at, p_unit) as bucket,
                       (count(*) filter (where kind = 'error'))::integer as errors,
                       (count(*) filter (where kind = 'dropped'))::integer as dropped,
                       (count(*) filter (where kind = 'not_opened'))::integer as not_opened
                  from tries group by 1) s
      ), '[]'::jsonb),
      'seriesBefore', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'problems', s.n) order by s.bucket)
          from (select public.insights_bucket(at, p_unit) as bucket, count(*)::integer as n from tries_before group by 1) s
      ), '[]'::jsonb),
      'categories', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.category, 'count', s.n) order by s.n desc, s.category)
          from (select category, count(*)::integer as n from tries group by category) s
      ), '[]'::jsonb),
      'gateways', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.key, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened, 'paid', s.paid)
                         order by s.errors + s.dropped + s.not_opened desc, s.paid desc, s.key)
          from (select k.key,
                       (select count(*) from tries t where coalesce(nullif(t.provider, ''), 'unknown') = k.key and t.kind = 'error')::integer as errors,
                       (select count(*) from tries t where coalesce(nullif(t.provider, ''), 'unknown') = k.key and t.kind = 'dropped')::integer as dropped,
                       (select count(*) from tries t where coalesce(nullif(t.provider, ''), 'unknown') = k.key and t.kind = 'not_opened')::integer as not_opened,
                       (select count(*) from went g where coalesce(nullif(g.provider, ''), 'unknown') = k.key)::integer as paid
                  from gateway_keys k) s
      ), '[]'::jsonb),
      'methods', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.key, 'count', s.errors, 'paid', s.paid) order by s.errors desc, s.paid desc, s.key)
          from (select k.key,
                       (select count(*) from tries t where t.kind = 'error' and lower(coalesce(t.method, 'unknown')) = k.key)::integer as errors,
                       (select count(*) from went g where g.method = k.key)::integer as paid
                  from method_keys k) s
      ), '[]'::jsonb),
      'outcomes', jsonb_build_object(
        'recovered', (select count(*) from subjects where outcome = 'recovered'),
        'other', (select count(*) from subjects where outcome = 'other'),
        'open', (select count(*) from subjects where outcome = 'open'),
        'lost', (select count(*) from subjects where outcome = 'lost')
      ),
      'tries', jsonb_build_object(
        'one', (select count(*) from went where failed = 0),
        'two', (select count(*) from went where failed = 1),
        'more', (select count(*) from went where failed >= 2)
      ),
      'older', (select coalesce(sum(m.failures), 0) from public.payment_failure_months m
                 where m.month >= (p_from at time zone 'Asia/Kolkata')::date and m.month < (p_to at time zone 'Asia/Kolkata')::date)
    )
  );
end;
$$;

-- One page of who had payment problems (not the team's own tests), newest
-- first, each with every try and every reminder. `p_outcome`: all, lost,
-- open, other or recovered.
create or replace function public.insights_payment_problems(p_from timestamptz, p_to timestamptz, p_outcome text default 'all', p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
begin
  perform public.insights_check(p_from, p_to);
  return (
    with subjects as (
      select f.booking_id, f.plan_order_id, max(f.at) as last_at, public.payment_outcome(f.booking_id, f.plan_order_id) as outcome
        from public.payment_failures f
       where f.at >= p_from and f.at < p_to and not public.is_team_email(f.email)
       group by f.booking_id, f.plan_order_id
    ),
    kept as (
      select s.*, count(*) over () as total from subjects s
       where coalesce(p_outcome, 'all') = 'all' or s.outcome = p_outcome
       order by s.last_at desc
       limit least(greatest(coalesce(p_limit, 20), 1), 100)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', coalesce((select max(total) from kept), 0),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'bookingId', k.booking_id,
                 'orderId', k.plan_order_id,
                 'what', case when k.booking_id is not null then 'booking' when o.kind = 'credits' then 'credits' else 'plan' end,
                 'service', b.service_slug,
                 'plan', coalesce(o.snapshot -> 'name' ->> 'en', o.snapshot ->> 'name'),
                 'startsAt', b.starts_at,
                 'email', coalesce(b.contact_email, o.email),
                 'name', coalesce(b.contact_name, nullif(o.contact_name, ''), split_part(coalesce(b.contact_email, o.email), '@', 1)),
                 'phone', coalesce(nullif(b.contact_phone, ''), nullif(o.contact_phone, '')),
                 'locale', coalesce(b.locale, o.locale, 'en'),
                 'paise', case when owner then coalesce(b.amount_paise, o.amount_paise) end,
                 'outcome', k.outcome,
                 'lastAt', k.last_at,
                 'followedUp', (select u.sent_at from public.payment_followups u where u.outcome = 'emailed'
                                  and (u.booking_id = k.booking_id or u.plan_order_id = k.plan_order_id)),
                 'reminders', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'at', r.at, 'by', r.by_name) order by r.at)
                                          from public.payment_reminders r
                                         where r.booking_id is not distinct from k.booking_id and r.plan_order_id is not distinct from k.plan_order_id), '[]'::jsonb),
                 'tries', (select jsonb_agg(jsonb_build_object('at', f.at, 'kind', f.kind, 'category', f.category, 'provider', nullif(f.provider, ''),
                                                               'method', f.method, 'code', f.code, 'reason', f.reason, 'source', f.source) order by f.at)
                             from public.payment_failures f
                            where f.booking_id is not distinct from k.booking_id and f.plan_order_id is not distinct from k.plan_order_id)
               ) order by k.last_at desc)
          from kept k
          left join public.bookings b on b.id = k.booking_id
          left join public.plan_orders o on o.id = k.plan_order_id
      ), '[]'::jsonb)
    )
  );
end;
$$;
