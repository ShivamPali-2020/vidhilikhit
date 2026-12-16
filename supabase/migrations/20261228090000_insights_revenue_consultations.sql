-- Insights Step 2, part 6: the Revenue and Consultations tabs
-- (docs/dashboard/SKILL.md → Insights → Revenue, Consultations).
--
-- * `insights_revenue()` (owners): the money ledger (`money_ledger`, by the
--   India day money moved) for a period and the period before: the parts
--   (online, direct, plans and credits, refunds, net), each day's parts (for
--   the race and the daily bars), the waterfall from full price to net
--   (our offers, gateways' own offers, refunds), and money by consultation,
--   gateway, method and offer, and refunds by reason.
-- * `credit_value()`: what one credit of a plan is worth (its price over its
--   credits), so a booking paid with a credit earns its share.
-- * `insights_consultations()` (staff; money for owners): per consultation,
--   bookings, held, free and credit ones and what it really earns; how
--   bookings were made; bookings over time with the period before; busiest
--   days and hours; days booked ahead; hours to confirm; and Year at a glance
--   (the last 365 days' bookings and money).
--
-- The team's own test bookings and plans are left out of everything.
-- 20261227090000_insights_website.sql is on test, so it isn't edited.

-- ---------------------------------------------------------------------------
-- Revenue (owners)
-- ---------------------------------------------------------------------------

-- A period's money in parts: online and direct bookings, plans and credits, refunds (as a positive amount), net.
create or replace function public.revenue_parts(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with picked as (
    select l.* from public.money_ledger l where l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)
  )
  select jsonb_build_object(
    'online', (select coalesce(sum(paise), 0) from picked where kind = 'booking' and way = 'online'),
    'direct', (select coalesce(sum(paise), 0) from picked where kind = 'booking' and way = 'direct'),
    'plans', (select coalesce(sum(paise), 0) from picked where kind in ('plan', 'credits')),
    'refunds', (select coalesce(-sum(paise), 0) from picked where kind = 'refund'),
    'net', (select coalesce(sum(paise), 0) from picked)
  );
$$;

-- Each India day of a period that had money, in parts (refunds positive).
create or replace function public.revenue_days(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'online', d.online, 'direct', d.direct, 'plans', d.plans, 'refunds', d.refunds) order by d.day), '[]'::jsonb)
    from (
      select l.day,
             coalesce(sum(l.paise) filter (where l.kind = 'booking' and l.way = 'online'), 0)::bigint as online,
             coalesce(sum(l.paise) filter (where l.kind = 'booking' and l.way = 'direct'), 0)::bigint as direct,
             coalesce(sum(l.paise) filter (where l.kind in ('plan', 'credits')), 0)::bigint as plans,
             coalesce(-sum(l.paise) filter (where l.kind = 'refund'), 0)::bigint as refunds
        from public.money_ledger l
       where l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)
       group by l.day
    ) d;
$$;

revoke execute on function public.revenue_parts(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.revenue_days(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_revenue(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  if not public.is_owner() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  return (
    with picked as (
      select l.* from public.money_ledger l where l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)
    ),
    income as (
      select * from picked where kind <> 'refund'
    )
    select jsonb_build_object(
      'now', public.revenue_parts(p_from, p_to),
      'before', public.revenue_parts(p_prev_from, p_prev_to),
      'days', public.revenue_days(p_from, p_to),
      'daysBefore', public.revenue_days(p_prev_from, p_prev_to),
      -- Full price → our offers → gateways' own offers → refunds → net (it adds up: full − offers − gateways − refunds = net).
      'waterfall', jsonb_build_object(
        'full', (select coalesce(sum(paise + coalesce(offer_discount_paise, 0) + coalesce(gateway_discount_paise, 0)), 0) from income),
        'offers', (select coalesce(sum(coalesce(offer_discount_paise, 0)), 0) from income),
        'gateways', (select coalesce(sum(coalesce(gateway_discount_paise, 0)), 0) from income),
        'refunds', (select coalesce(-sum(paise), 0) from picked where kind = 'refund'),
        'net', (select coalesce(sum(paise), 0) from picked)
      ),
      'services', (select coalesce(jsonb_agg(jsonb_build_object('key', s.slug, 'paise', s.paise, 'count', s.n, 'refunds', s.refunds) order by s.paise desc, s.slug), '[]'::jsonb)
                     from (select service_slug as slug, sum(paise)::bigint as paise,
                                  (count(*) filter (where kind = 'booking'))::integer as n,
                                  coalesce(-sum(paise) filter (where kind = 'refund'), 0)::bigint as refunds
                             from picked where service_slug is not null group by service_slug) s),
      'gateways', (select coalesce(jsonb_agg(jsonb_build_object('key', g.key, 'paise', g.paise, 'count', g.n) order by g.paise desc, g.key), '[]'::jsonb)
                     from (select coalesce(gateway, 'other') as key, sum(paise)::bigint as paise, count(*)::integer as n
                             from income where way = 'online' group by 1) g),
      'methods', (select coalesce(jsonb_agg(jsonb_build_object('key', m.key, 'paise', m.paise, 'count', m.n) order by m.paise desc, m.key), '[]'::jsonb)
                    from (select coalesce(lower(method), 'other') as key, sum(paise)::bigint as paise, count(*)::integer as n
                            from income group by 1) m),
      'offers', (select coalesce(jsonb_agg(jsonb_build_object('key', o.key, 'count', o.n, 'discount', o.discount, 'paise', o.paise) order by o.n desc, o.key), '[]'::jsonb)
                   from (select offer_label as key, count(*)::integer as n, sum(coalesce(offer_discount_paise, 0))::bigint as discount, sum(paise)::bigint as paise
                           from income where offer_label is not null group by 1) o),
      'refundReasons', (select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'count', r.n, 'paise', r.paise) order by r.paise desc, r.key), '[]'::jsonb)
                          from (select coalesce(reason, 'other') as key, count(*)::integer as n, -sum(paise)::bigint as paise
                                  from picked where kind = 'refund' group by 1) r)
    )
  );
end;
$$;

revoke execute on function public.insights_revenue(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.insights_revenue(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Consultations
-- ---------------------------------------------------------------------------

-- One credit of a plan: its price over the credits it came with (0 for a free plan or one without credits).
create or replace function public.credit_value(p_subscription uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when c.credits > 0 then round(s.amount_paise::numeric / c.credits)::bigint else 0 end
    from public.client_subscriptions s
    cross join lateral (
      select coalesce(sum(case when (l ->> 'credits') ~ '^[0-9]+$' then (l ->> 'credits')::integer else 0 end), 0) as credits
        from jsonb_array_elements(s.snapshot -> 'lines') l
    ) c
   where s.id = p_subscription;
$$;

revoke execute on function public.credit_value(uuid) from public, anon, authenticated;

-- How a booking was made: website, whatsapp (the team, from a WhatsApp chat with a website code), team, free or credit.
create or replace function public.booking_way(p_paid_by text, p_made_by uuid, p_visitor uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_paid_by = 'subscription' then 'credit' when p_paid_by = 'free' then 'free'
              when p_made_by is null then 'website' when p_visitor is not null then 'whatsapp' else 'team' end;
$$;

create or replace function public.insights_consultations(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  unit text := case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end;
  year_from date := public.ist_today() - 364;
begin
  perform public.insights_check(p_from, p_to);
  return (
    with made as (
      select b.* from public.bookings b
       where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
         and not public.is_team_email(b.contact_email)
    ),
    -- Sessions held in the period (by the session's date), whenever they were booked.
    held as (
      select b.* from public.bookings b
       where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)
         and not public.is_team_email(b.contact_email)
    ),
    money as (
      select l.booking_id, sum(l.paise)::bigint as paise
        from public.money_ledger l
       where l.booking_id in (select id from made union select id from held)
       group by l.booking_id
    ),
    -- What each booking really earns: what was paid (after offers) less refunds, or a credit's share of its plan.
    earned as (
      select x.id, x.service_slug, x.paid_by,
             coalesce(m.paise, 0) + case when x.paid_by = 'subscription' then coalesce(public.credit_value(x.subscription_id), 0) else 0 end as paise,
             case when x.paid_by = 'subscription' then coalesce(public.credit_value(x.subscription_id), 0) else 0 end as credit
        from (select id, service_slug, paid_by, subscription_id from made union select id, service_slug, paid_by, subscription_id from held) x
        left join money m on m.booking_id = x.id
    ),
    waited as (
      select extract(epoch from (c.at - coalesce(r.at, m.created_at))) / 3600.0 as hours
        from made m
        join lateral (select min(e.created_at) as at from public.booking_events e
                       where e.booking_id = m.id and e.from_status = 'awaiting_approval' and e.to_status = 'confirmed') c on c.at is not null
        left join lateral (select min(e.created_at) as at from public.booking_events e
                            where e.booking_id = m.id and e.to_status = 'awaiting_approval') r on true
    ),
    busy as (
      select b.starts_at from public.bookings b
       where b.starts_at >= p_from and b.starts_at < p_to and not public.is_team_email(b.contact_email)
         and (public.session_held(b.status, b.ends_at) or (b.status = 'confirmed' and b.starts_at > now()))
    ),
    services as (
      select coalesce(mm.slug, hh.slug) as slug, coalesce(mm.combo, hh.combo, false) as combo,
             coalesce(mm.bookings, 0) as bookings, coalesce(mm.free, 0) as free, coalesce(mm.credit, 0) as credit,
             coalesce(mm.paise, 0) as paise, coalesce(mm.credit_paise, 0) as credit_paise,
             coalesce(hh.sessions, 0) as sessions, coalesce(hh.paise, 0) as sessions_paise
        from (select m.service_slug as slug, bool_or(m.combo is not null) as combo, count(*)::integer as bookings,
                     (count(*) filter (where m.paid_by = 'free'))::integer as free,
                     (count(*) filter (where m.paid_by = 'subscription'))::integer as credit,
                     sum(e.paise)::bigint as paise, sum(e.credit)::bigint as credit_paise
                from made m join earned e on e.id = m.id group by m.service_slug) mm
        full join (select h.service_slug as slug, bool_or(h.combo is not null) as combo, count(*)::integer as sessions, sum(e.paise)::bigint as paise
                     from held h join earned e on e.id = h.id group by h.service_slug) hh on hh.slug = mm.slug
    )
    select jsonb_build_object(
      'owner', owner,
      'total', (select count(*) from made),
      'before', (select count(*) from public.bookings b
                  where b.created_at >= p_prev_from and b.created_at < p_prev_to and public.went_through(b.status)
                    and not public.is_team_email(b.contact_email)),
      'held', (select count(*) from held),
      'services', (select coalesce(jsonb_agg(jsonb_build_object(
                            'slug', s.slug, 'combo', s.combo, 'bookings', s.bookings, 'free', s.free, 'credit', s.credit,
                            'paise', case when owner then s.paise end,
                            'creditPaise', case when owner then s.credit_paise end,
                            'sessions', s.sessions,
                            'sessionsPaise', case when owner then s.sessions_paise end)
                          order by s.bookings desc, s.sessions desc, s.slug), '[]'::jsonb)
                     from services s),
      'ways', jsonb_build_object(
        'website', (select count(*) from made where public.booking_way(paid_by, made_by, visitor_id) = 'website'),
        'whatsapp', (select count(*) from made where public.booking_way(paid_by, made_by, visitor_id) = 'whatsapp'),
        'team', (select count(*) from made where public.booking_way(paid_by, made_by, visitor_id) = 'team'),
        'free', (select count(*) from made where paid_by = 'free'),
        'credit', (select count(*) from made where paid_by = 'subscription')
      ),
      'series', (select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket, 'bookings', s.n) order by s.bucket), '[]'::jsonb)
                   from (select public.insights_bucket(created_at, unit) as bucket, count(*)::integer as n from made group by 1) s),
      'seriesBefore', (select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket, 'bookings', s.n) order by s.bucket), '[]'::jsonb)
                         from (select public.insights_bucket(b.created_at, unit) as bucket, count(*)::integer as n
                                 from public.bookings b
                                where b.created_at >= p_prev_from and b.created_at < p_prev_to and public.went_through(b.status)
                                  and not public.is_team_email(b.contact_email)
                                group by 1) s),
      'heat', (select coalesce(jsonb_agg(jsonb_build_object('day', h.dow, 'hour', h.hour, 'count', h.n) order by h.dow, h.hour), '[]'::jsonb)
                 from (select extract(isodow from starts_at at time zone 'Asia/Kolkata')::integer as dow,
                              extract(hour from starts_at at time zone 'Asia/Kolkata')::integer as hour,
                              count(*)::integer as n
                         from busy group by 1, 2) h),
      'leadDays', (select round((percentile_cont(0.5) within group (order by extract(epoch from (starts_at - created_at)) / 86400.0))::numeric, 1) from made),
      'waitHours', (select round((percentile_cont(0.5) within group (order by hours))::numeric, 1) from waited),
      'rescheduled', (select count(*) from public.booking_events e
                       join public.bookings b on b.id = e.booking_id
                      where e.kind = 'rescheduled' and e.created_at >= p_from and e.created_at < p_to and not public.is_team_email(b.contact_email)),
      -- Year at a glance: the last 365 India days (whatever the period), bookings made and money in (owners).
      'year', (select coalesce(jsonb_agg(jsonb_build_object('day', y.day, 'bookings', y.bookings, 'paise', case when owner then y.paise end) order by y.day), '[]'::jsonb)
                 from (select x.day, sum(x.bookings)::integer as bookings, sum(x.paise)::bigint as paise
                         from (select (b.created_at at time zone 'Asia/Kolkata')::date as day, 1 as bookings, 0::bigint as paise
                                 from public.bookings b
                                where b.created_at >= public.ist_start(year_from) and public.went_through(b.status)
                                  and not public.is_team_email(b.contact_email)
                               union all
                               select l.day, 0, l.paise
                                 from public.money_ledger l
                                where owner and l.day >= year_from and not public.is_team_email(l.email)) x
                        group by x.day) y),
      'yearFrom', year_from
    )
  );
end;
$$;

revoke execute on function public.insights_consultations(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.insights_consultations(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;
