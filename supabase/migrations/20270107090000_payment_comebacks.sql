-- Who had trouble paying: did they come back? (docs/dashboard/SKILL.md →
-- Insights → Payments; asked 2026-12-17.)
--
-- `payment_comeback(booking, order, after)`: the website visits that started
-- after `after` (the last failed try) by the same browser (the booking's or
-- plan order's `visitor_id`) or by any browser the same client was signed in
-- on (`visit_people`, matched by email). Null when there are none (or the
-- visits are older than the 90 days kept). Else `{at, visits, source,
-- campaign, linkName, visit, seenAt}`: when the first of them started and
-- where it came from (a reminder email's links say `payment-trouble`), how
-- many, and the latest (its journey, and whether they're on the site now).
-- A try and a comeback in the same visit (back within 30 idle minutes) isn't
-- a comeback: only a new visit is.
--
-- `insights_payment_problems` gives each row `cameBack` and the plan's name in
-- every language (`planWords`, for the WhatsApp message in the client's
-- language), and takes `p_outcome = 'back'` (came back, however it ended).
-- `insights_payments` gives `cameBack` per outcome for "Did they pay in the
-- end?". Otherwise both are as in 20261229090000_insights_payments.sql.

create or replace function public.payment_comeback(p_booking uuid, p_order uuid, p_after timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with subject as (
    select b.visitor_id, lower(b.contact_email) as email from public.bookings b where b.id = p_booking
    union all
    select o.visitor_id, lower(o.email) from public.plan_orders o where o.id = p_order
  ),
  browsers as (
    select s.visitor_id as visitor from subject s where s.visitor_id is not null
    union
    select v.visitor
      from public.profiles f
      join public.visit_people vp on vp.person = f.id
      join public.site_visits v on v.id = vp.visit
     where lower(f.email) in (select s.email from subject s)
  ),
  back as (
    select v.* from public.site_visits v
     where v.visitor in (select b.visitor from browsers b) and v.started_at > p_after
  ),
  first_back as (select * from back order by started_at, id limit 1),
  last_back as (select * from back order by coalesce(seen_at, last_at) desc, id limit 1)
  select jsonb_build_object(
           'at', f.started_at,
           'visits', (select count(*) from back),
           'source', f.source,
           'campaign', f.campaign,
           'linkName', (select k.name from public.marketing_links k where k.id = f.link),
           'visit', l.id,
           'seenAt', l.seen_at)
    from first_back f, last_back l;
$$;

revoke execute on function public.payment_comeback(uuid, uuid, timestamptz) from public, anon, authenticated;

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
      select t.booking_id, t.plan_order_id, public.payment_outcome(t.booking_id, t.plan_order_id) as outcome,
             public.payment_comeback(t.booking_id, t.plan_order_id, max(t.at)) is not null as came_back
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
      -- Of each, how many came back to the website after their last failed try.
      'cameBack', jsonb_build_object(
        'recovered', (select count(*) from subjects where outcome = 'recovered' and came_back),
        'other', (select count(*) from subjects where outcome = 'other' and came_back),
        'open', (select count(*) from subjects where outcome = 'open' and came_back),
        'lost', (select count(*) from subjects where outcome = 'lost' and came_back)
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
-- first, each with every try, every reminder and whether they came back.
-- `p_outcome`: all, lost, open, other, recovered or back (came back).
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
      select f.booking_id, f.plan_order_id, max(f.at) as last_at, public.payment_outcome(f.booking_id, f.plan_order_id) as outcome,
             public.payment_comeback(f.booking_id, f.plan_order_id, max(f.at)) as came_back
        from public.payment_failures f
       where f.at >= p_from and f.at < p_to and not public.is_team_email(f.email)
       group by f.booking_id, f.plan_order_id
    ),
    kept as (
      select s.*, count(*) over () as total from subjects s
       where coalesce(p_outcome, 'all') = 'all' or s.outcome = p_outcome or (p_outcome = 'back' and s.came_back is not null)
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
                 'planWords', case when jsonb_typeof(o.snapshot -> 'name') = 'object' then o.snapshot -> 'name' end,
                 'startsAt', b.starts_at,
                 'email', coalesce(b.contact_email, o.email),
                 'name', coalesce(b.contact_name, nullif(o.contact_name, ''), split_part(coalesce(b.contact_email, o.email), '@', 1)),
                 'phone', coalesce(nullif(b.contact_phone, ''), nullif(o.contact_phone, '')),
                 'locale', coalesce(b.locale, o.locale, 'en'),
                 'paise', case when owner then coalesce(b.amount_paise, o.amount_paise) end,
                 'outcome', k.outcome,
                 'lastAt', k.last_at,
                 'cameBack', k.came_back,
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
