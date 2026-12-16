-- Insights Step 2: the Command centre's numbers (docs/dashboard/insights-step-2-plan.md).
--
-- * The team's test bookings are left out of every number: a booking or plan
--   whose client email is on the team (`admin_emails`) isn't counted in
--   bookings, sessions, money, the journey or averages. They're counted apart
--   ("3 test bookings by the team, not counted"). Bookings the team make for
--   real clients count as usual (the client's email isn't the team's).
-- * Pulse (`insights_pulse`): visitors, signed-in clients, bookings that went
--   through, sessions held, money in (owners), bookings from website visits;
--   the period before; small trend lines; best-ever badges; and, for this
--   month, On pace for (owners): money in so far, payment links waiting, and
--   the past 8 weeks' daily average for the days left, against an optional
--   monthly goal (`money_goals`).
-- * Needs attention (`insights_attention`): requests waiting over a day,
--   refunds owed (owners), people interested who didn't book, and warnings
--   (payment failures, visitors, a source gone quiet) against the past 8
--   weeks' usual, each with a minimum so a quiet week raises no alarm.
-- * Interested but didn't book (`interested_people`): signed-in clients whose
--   visit reached a booking page and who haven't booked anything since.
-- * Every number opens its list (`insights_rows`), money only for owners.

-- ---------------------------------------------------------------------------
-- Shared pieces
-- ---------------------------------------------------------------------------

-- An email on the team (owners and the team): their bookings are tests.
create or replace function public.is_team_email(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_emails a where a.email = lower(btrim(coalesce(p_email, ''))));
$$;

revoke execute on function public.is_team_email(text) from public, anon, authenticated;

-- Midnight India time at the start of a date.
create or replace function public.ist_start(p_day date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_day::timestamp at time zone 'Asia/Kolkata';
$$;

-- The last India date a period covers (its end is just after it).
create or replace function public.ist_last_day(p_to timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select ((p_to - interval '1 microsecond') at time zone 'Asia/Kolkata')::date;
$$;

-- Visits are kept one by one for 90 days: from this moment on, a period's visitors are exact.
create or replace function public.visits_kept_from()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select public.ist_start(public.ist_today() - 89);
$$;

-- ---------------------------------------------------------------------------
-- Monthly money goal (owners)
-- ---------------------------------------------------------------------------

-- One row per month it was set or changed; a month's goal is the latest set
-- on or before it (kept for later months until changed). `paise` null: no goal
-- from that month on.
create table public.money_goals (
  month date primary key check (month = date_trunc('month', month)::date),
  paise bigint check (paise is null or paise between 100 and 100000000000),
  set_by uuid references auth.users (id) on delete set null,
  set_at timestamptz not null default now()
);

comment on table public.money_goals is
  'Owners'' monthly money goal for Insights'' On pace bar: a row per month it was set; kept for later months until changed. Read and set through the Insights functions only.';

alter table public.money_goals enable row level security;
revoke all on table public.money_goals from anon, authenticated;

create or replace function public.money_goal_for(p_day date)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select g.paise from public.money_goals g
   where g.month <= date_trunc('month', p_day)::date
   order by g.month desc
   limit 1;
$$;

revoke execute on function public.money_goal_for(date) from public, anon, authenticated;

-- Sets (or with null, clears) the goal from this month on (owners).
create or replace function public.set_money_goal(p_paise bigint)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  if p_paise is not null and (p_paise < 100 or p_paise > 100000000000) then
    raise exception 'bad goal' using errcode = '22023';
  end if;
  insert into public.money_goals as g (month, paise, set_by)
  values (date_trunc('month', public.ist_today())::date, p_paise, auth.uid())
  on conflict (month) do update set paise = excluded.paise, set_by = excluded.set_by, set_at = now();
  return p_paise;
end;
$$;

revoke execute on function public.set_money_goal(bigint) from public, anon;
grant execute on function public.set_money_goal(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Pulse
-- ---------------------------------------------------------------------------

-- A period's headline numbers. `p_exact`: visitors from the visits themselves
-- (each visitor once); otherwise from the daily totals (a visitor seen on two
-- days counts twice) and no signed-in clients (those links are kept 90 days).
create or replace function public.insights_pulse_parts(p_from timestamptz, p_to timestamptz, p_owner boolean, p_exact boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'visitors', case when p_exact
      then (select count(distinct v.visitor) from public.site_visits v where v.started_at >= p_from and v.started_at < p_to)
      else (select coalesce(sum(d.visitors), 0) from public.site_days d
             where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day <= public.ist_last_day(p_to)) end,
    'signedIn', case when p_exact
      then (select count(distinct p.person) from public.visit_people p join public.site_visits v on v.id = p.visit
             where v.started_at >= p_from and v.started_at < p_to) end,
    'bookings', (select count(*) from public.bookings b
                  where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
                    and not public.is_team_email(b.contact_email)),
    'fromVisits', (select count(*) from public.bookings b
                    where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
                      and b.visitor_id is not null and not public.is_team_email(b.contact_email)),
    'sessions', (select count(*) from public.bookings b
                  where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)
                    and not public.is_team_email(b.contact_email)),
    'money', case when p_owner then (select coalesce(sum(l.paise), 0) from public.money_ledger l
                                      where l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)) end
  );
$$;

revoke execute on function public.insights_pulse_parts(timestamptz, timestamptz, boolean, boolean) from public, anon, authenticated;

-- The team's own test bookings and plans in a period (left out of every number, counted here).
create or replace function public.team_tests(p_from timestamptz, p_to timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ((select count(*) from public.bookings b
            where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')
              and public.is_team_email(b.contact_email))
        + (select count(*) from public.client_subscriptions s
            where s.created_at >= p_from and s.created_at < p_to and s.paid_by in ('online', 'outside')
              and public.is_team_email(s.email)))::integer;
$$;

revoke execute on function public.team_tests(timestamptz, timestamptz) from public, anon, authenticated;

-- On pace for (owners, this month): money in so far, payment links the team
-- sent that aren't paid yet, and the past 8 weeks' daily average for the days
-- left after today (only once the ledger goes back 8 weeks), with the goal.
create or replace function public.insights_pace()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with span as (
    select public.ist_today() as today,
           date_trunc('month', public.ist_today())::date as first,
           (date_trunc('month', public.ist_today()) + interval '1 month')::date as next
  ),
  ledger as (
    select l.* from public.money_ledger l where not public.is_team_email(l.email)
  ),
  parts as (
    select (select coalesce(sum(l.paise), 0) from ledger l where l.at >= public.ist_start(s.first) and l.at < now())::bigint as received,
           (select coalesce(sum(b.amount_paise), 0) from public.bookings b
             where b.status = 'held' and b.made_by is not null and b.hold_expires_at > now()
               and not public.is_team_email(b.contact_email))::bigint as waiting,
           (s.next - s.today - 1) as days_left,
           case when (select min(l.day) from ledger l) <= s.today - 56
                then round((select coalesce(sum(l.paise), 0) from ledger l
                             where l.day >= s.today - 56 and l.day < s.today) / 56.0 * (s.next - s.today - 1))::bigint
           end as expected,
           public.money_goal_for(s.today) as goal
      from span s
  )
  select jsonb_build_object('received', received, 'waiting', waiting, 'expected', expected, 'daysLeft', days_left, 'goal', goal,
                            'total', received + waiting + coalesce(expected, 0))
    from parts;
$$;

revoke execute on function public.insights_pace() from public, anon, authenticated;

-- Best ever: for a calendar month (this month so far, or last month), whether
-- its bookings (and money, owners) beat every earlier month (at least two
-- earlier months, and at least 3 bookings); and the period's busiest day of
-- visitors when no earlier day had as many (after at least 14 days, 10 or more).
create or replace function public.insights_best(p_from timestamptz, p_to timestamptz, p_owner boolean, p_bookings integer, p_money bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with span as (
    select (p_from at time zone 'Asia/Kolkata')::date as first,
           p_from = public.ist_start(date_trunc('month', p_from at time zone 'Asia/Kolkata')::date)
             and p_to <= public.ist_start((date_trunc('month', p_from at time zone 'Asia/Kolkata') + interval '1 month')::date) as is_month
  ),
  booking_months as (
    select date_trunc('month', b.created_at at time zone 'Asia/Kolkata')::date as month, count(*) as n
      from public.bookings b
     where b.created_at < p_from and public.went_through(b.status) and not public.is_team_email(b.contact_email)
     group by 1
  ),
  money_months as (
    select date_trunc('month', l.day)::date as month, sum(l.paise) as paise
      from public.money_ledger l
     where l.at < p_from and not public.is_team_email(l.email)
     group by 1
  ),
  busiest as (
    select d.day, d.visitors from public.site_days d
     where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day <= public.ist_last_day(p_to)
     order by d.visitors desc, d.day desc
     limit 1
  )
  select jsonb_build_object(
    'bookings', (select s.is_month and (select count(*) from booking_months) >= 2 and p_bookings >= 3
                        and p_bookings > (select coalesce(max(n), 0) from booking_months) from span s),
    'money', case when p_owner then (select s.is_month and (select count(*) from money_months) >= 2 and p_money > 0
                                            and p_money > (select coalesce(max(paise), 0) from money_months) from span s) end,
    'visitorsDay', (select jsonb_build_object('day', b.day, 'visitors', b.visitors) from busiest b
                     where b.visitors >= 10
                       and (select count(*) from public.site_days d where d.day < b.day) >= 14
                       and b.visitors > (select coalesce(max(d.visitors), 0) from public.site_days d where d.day < b.day))
  );
$$;

revoke execute on function public.insights_best(timestamptz, timestamptz, boolean, integer, bigint) from public, anon, authenticated;

create or replace function public.insights_pulse(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  exact boolean := least(p_from, p_prev_from) >= public.visits_kept_from();
  this_month boolean := p_from = public.ist_start(date_trunc('month', public.ist_today())::date) and p_to > now() - interval '1 hour';
  now_parts jsonb;
begin
  perform public.insights_check(p_from, p_to);
  now_parts := public.insights_pulse_parts(p_from, p_to, owner, exact);
  return jsonb_build_object(
    'owner', owner,
    'exact', exact,
    'now', now_parts,
    'before', public.insights_pulse_parts(p_prev_from, p_prev_to, owner, exact),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', k.bucket, 'visitors', k.visitors, 'bookings', k.bookings, 'sessions', k.sessions,
                                          'money', case when owner then k.money end) order by k.bucket)
        from (
          select x.bucket, sum(x.visitors)::integer as visitors, sum(x.bookings)::integer as bookings,
                 sum(x.sessions)::integer as sessions, sum(x.money)::bigint as money
            from (
              select date_trunc(case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end, d.day::timestamp)::date as bucket,
                     d.visitors, 0 as bookings, 0 as sessions, 0 as money
                from public.site_days d
               where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day <= public.ist_last_day(p_to)
              union all
              select public.insights_bucket(b.created_at, p_unit), 0, 1, 0, 0
                from public.bookings b
               where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status) and not public.is_team_email(b.contact_email)
              union all
              select public.insights_bucket(b.starts_at, p_unit), 0, 0, 1, 0
                from public.bookings b
               where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at) and not public.is_team_email(b.contact_email)
              union all
              select public.insights_bucket(l.at, p_unit), 0, 0, 0, l.paise
                from public.money_ledger l
               where owner and l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)
            ) x
           group by x.bucket
        ) k
    ), '[]'::jsonb),
    'tests', public.team_tests(p_from, p_to),
    'pace', case when owner and this_month then public.insights_pace() end,
    'best', public.insights_best(p_from, p_to, owner, (now_parts ->> 'bookings')::integer, (now_parts ->> 'money')::bigint),
    'since', (select min(d.day) from public.site_days d)
  );
end;
$$;

revoke execute on function public.insights_pulse(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.insights_pulse(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Interested but didn't book
-- ---------------------------------------------------------------------------

-- Signed-in clients whose visit in the period reached a booking page (or
-- further: a time, details, contact, the payment window, a failed payment),
-- and who haven't booked anything since that visit started: no booking past
-- paying (or a payment link waiting) and no plan paid for. Their latest such
-- visit, how far it got and which consultation.
create or replace function public.interested_people(p_from timestamptz, p_to timestamptz)
returns table (person uuid, visit uuid, started_at timestamptz, last_at timestamptz, steps integer, service text)
language sql
stable
security definer
set search_path = ''
as $$
  with reached as (
    select distinct on (vp.person) vp.person, v.id, v.started_at, v.last_at, v.steps, v.events
      from public.visit_people vp
      join public.site_visits v on v.id = vp.visit
     where v.started_at >= p_from and v.started_at < p_to
       and (v.steps & (4 | 8 | 16 | 32 | 64 | 256)) <> 0
     order by vp.person, v.started_at desc
  )
  select r.person, r.id, r.started_at, r.last_at, r.steps,
         coalesce(
           (select e ->> 2 from jsonb_array_elements(r.events) with ordinality as x(e, n)
             where e ->> 1 in ('time', 'details', 'contact', 'pay') and e ->> 2 ~ '^[a-z0-9-]{1,80}$'
             order by n desc limit 1),
           (select substring(e ->> 2 from '^/(?:en|hi|mr)/book/([a-z0-9-]{1,80})/$') from jsonb_array_elements(r.events) with ordinality as x(e, n)
             where e ->> 1 = 'view' and e ->> 2 ~ '^/(en|hi|mr)/book/[a-z0-9-]{1,80}/$' and e ->> 2 !~ '/book/status/$'
             order by n desc limit 1)
         )
    from reached r
    join public.profiles p on p.id = r.person
   where not public.is_team_email(p.email)
     and not exists (select 1 from public.bookings b
                      where b.contact_email = lower(p.email) and b.created_at >= r.started_at
                        and (b.status not in ('held', 'expired') or (b.status = 'held' and b.made_by is not null)))
     and not exists (select 1 from public.plan_orders o
                      where lower(o.email) = lower(p.email) and o.created_at >= r.started_at and o.status = 'paid');
$$;

revoke execute on function public.interested_people(timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Needs attention
-- ---------------------------------------------------------------------------

-- The middle of a list of numbers (the usual week).
create or replace function public.median_of(p_values numeric[])
returns numeric
language sql
immutable
set search_path = ''
as $$
  select (percentile_cont(0.5) within group (order by x))::numeric from unnest(p_values) x;
$$;

-- What needs a look now (owners and the team; refunds owed are the owners').
-- To-dos stay until handled: requests waiting over 24 hours, refunds owed,
-- people interested in the last 7 days who didn't book. Warnings compare the
-- last 7 days with the 8 weeks before (the usual week = their median):
-- payment failures (at least 3, and at least twice the usual), visitors (a
-- usual of at least 20 and under 60% of it, once 9 weeks of visits exist),
-- and a source that brought at least 3 bookings in the 8 weeks before the
-- last 2 and none since. Each item carries `value`, so a warning someone saw
-- can come back sooner when it gets worse.
create or replace function public.insights_attention()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  items jsonb := '[]'::jsonb;
  waiting integer;
  oldest timestamptz;
  owed integer;
  interested integer;
  weeks numeric[];
  this_week integer;
  usual numeric;
  quiet record;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select count(*), min(b.created_at) into waiting, oldest
    from public.bookings b where b.status = 'awaiting_approval' and b.created_at < now() - interval '24 hours';
  if waiting > 0 then
    items := items || jsonb_build_object('key', 'requests', 'kind', 'todo', 'value', waiting,
                                         'hours', floor(extract(epoch from now() - oldest) / 3600)::integer);
  end if;

  if owner then
    select count(*) into owed from public.refunds r where r.status = 'owed';
    if owed > 0 then
      items := items || jsonb_build_object('key', 'refunds', 'kind', 'todo', 'value', owed);
    end if;
  end if;

  select count(*) into interested from public.interested_people(now() - interval '7 days', now());
  if interested > 0 then
    items := items || jsonb_build_object('key', 'interested', 'kind', 'todo', 'value', interested);
  end if;

  -- Payment failures (tries that failed or never opened; closed windows aren't failures), not the team's.
  select count(*) into this_week from public.payment_failures f
   where f.at >= now() - interval '7 days' and f.kind <> 'dropped' and not public.is_team_email(f.email);
  select array_agg(n) into weeks from (
    select (select count(*) from public.payment_failures f
             where f.at >= now() - make_interval(days => 7 * (w + 1)) and f.at < now() - make_interval(days => 7 * w)
               and f.kind <> 'dropped' and not public.is_team_email(f.email))::numeric as n
      from generate_series(1, 8) w
  ) x;
  usual := public.median_of(weeks);
  if this_week >= 3 and this_week >= 2 * usual then
    items := items || jsonb_build_object('key', 'failures', 'kind', 'warning', 'value', this_week, 'usual', round(usual, 1));
  end if;

  -- Visitors, once 9 weeks of visits are kept.
  if (select min(v.started_at) from public.site_visits v) <= now() - interval '63 days' then
    select count(distinct v.visitor) into this_week from public.site_visits v where v.started_at >= now() - interval '7 days';
    select array_agg(n) into weeks from (
      select (select count(distinct v.visitor) from public.site_visits v
               where v.started_at >= now() - make_interval(days => 7 * (w + 1)) and v.started_at < now() - make_interval(days => 7 * w))::numeric as n
        from generate_series(1, 8) w
    ) x;
    usual := public.median_of(weeks);
    if usual >= 20 and this_week < 0.6 * usual then
      items := items || jsonb_build_object('key', 'visitors', 'kind', 'warning', 'value', this_week, 'usual', round(usual));
    end if;
  end if;

  -- A source that usually brings bookings and has brought none for 2 weeks (the one that brought most before).
  select b.source, count(*) as n into quiet
    from public.bookings b
   where b.source is not null and b.source <> 'direct'
     and b.created_at >= now() - interval '70 days' and b.created_at < now() - interval '14 days'
     and public.went_through(b.status) and not public.is_team_email(b.contact_email)
     and not exists (select 1 from public.bookings o where o.source = b.source and o.created_at >= now() - interval '14 days'
                       and public.went_through(o.status) and not public.is_team_email(o.contact_email))
   group by b.source
  having count(*) >= 3
   order by count(*) desc, b.source
   limit 1;
  if quiet.source is not null then
    items := items || jsonb_build_object('key', 'source', 'kind', 'warning', 'value', 14, 'source', quiet.source, 'usual', quiet.n);
  end if;

  return jsonb_build_object('owner', owner, 'items', items);
end;
$$;

revoke execute on function public.insights_attention() from public, anon;
grant execute on function public.insights_attention() to authenticated;

-- ---------------------------------------------------------------------------
-- Every number opens its list
-- ---------------------------------------------------------------------------

-- How a booking was made, in a word: credit, free, team (made in the dashboard) or website.
create or replace function public.booking_how(p_paid_by text, p_made_by uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_paid_by = 'subscription' then 'credit' when p_paid_by = 'free' then 'free'
              when p_made_by is not null then 'team' else 'website' end;
$$;

-- The rows behind a number, newest first (`p_limit` up to 2,000, for Download CSV):
-- bookings (went through, made in the period), fromVisits (of those, from website visits),
-- sessions (held in the period), tests (the team's own), money (owners: the ledger without
-- the team's tests), visits (the period's visits, while they're kept), signedIn (clients and
-- their visits), requests (waiting over 24 hours, any period), links (payment links waiting),
-- interested (in the period). Money is null for the team.
create or replace function public.insights_rows(p_list text, p_from timestamptz, p_to timestamptz, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  size integer := least(greatest(coalesce(p_limit, 50), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.insights_check(p_from, p_to);

  if p_list in ('bookings', 'fromVisits', 'sessions', 'tests', 'requests', 'links') then
    return (
      with picked as (
        select b.* from public.bookings b
         where case p_list
                 when 'bookings' then b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status) and not public.is_team_email(b.contact_email)
                 when 'fromVisits' then b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status) and b.visitor_id is not null and not public.is_team_email(b.contact_email)
                 when 'sessions' then b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at) and not public.is_team_email(b.contact_email)
                 when 'tests' then b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired') and public.is_team_email(b.contact_email)
                 when 'requests' then b.status = 'awaiting_approval' and b.created_at < now() - interval '24 hours'
                 else b.status = 'held' and b.made_by is not null and b.hold_expires_at > now()
               end
      ),
      page as (
        select * from picked
         order by case when p_list = 'sessions' then starts_at else created_at end desc, id
         limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', p.id, 'reference', p.reference, 'createdAt', p.created_at, 'startsAt', p.starts_at,
                   'name', p.contact_name, 'email', p.contact_email, 'service', p.service_slug, 'status', p.status,
                   'how', public.booking_how(p.paid_by, p.made_by), 'source', p.source,
                   'confirmBy', p.confirm_by, 'expiresAt', p.hold_expires_at,
                   'paise', case when owner then p.amount_paise end
                 ) order by case when p_list = 'sessions' then p.starts_at else p.created_at end desc, p.id)
            from page p
        ), '[]'::jsonb)
      )
    );
  end if;

  if p_list = 'money' then
    if not owner then
      raise exception 'owners only' using errcode = '42501';
    end if;
    return (
      with picked as (
        select l.* from public.money_ledger l where l.at >= p_from and l.at < p_to and not public.is_team_email(l.email)
      ),
      page as (
        select * from picked order by at desc, coalesce(booking_id, subscription_id) limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'paise', (select coalesce(sum(paise), 0) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'kind', kind, 'way', way, 'day', day, 'at', at, 'paise', paise,
                   'bookingId', booking_id, 'subscriptionId', subscription_id,
                   'service', service_slug, 'plan', plan_name, 'gateway', gateway, 'method', method,
                   'offer', offer_label, 'email', email, 'name', name, 'reason', reason
                 ) order by at desc)
            from page
        ), '[]'::jsonb)
      )
    );
  end if;

  if p_list = 'visits' then
    return (
      with picked as (
        select v.* from public.site_visits v where v.started_at >= p_from and v.started_at < p_to
      ),
      page as (
        select * from picked order by started_at desc, id limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'visitors', (select count(distinct visitor) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', p.id, 'startedAt', p.started_at, 'lastAt', p.last_at, 'newVisitor', p.new_visitor,
                   'source', p.source, 'medium', p.medium, 'campaign', p.campaign, 'landing', p.landing,
                   'device', p.device, 'lang', p.lang, 'city', p.city, 'views', p.views, 'steps', p.steps,
                   'person', (select jsonb_build_object('id', f.id, 'name', f.full_name, 'email', f.email)
                                from public.visit_people vp join public.profiles f on f.id = vp.person where vp.visit = p.id)
                 ) order by p.started_at desc, p.id)
            from page p
        ), '[]'::jsonb)
      )
    );
  end if;

  if p_list = 'signedIn' then
    return (
      with picked as (
        select vp.person, count(*) as visits, max(v.started_at) as last_at, bit_or(v.steps) as steps
          from public.visit_people vp join public.site_visits v on v.id = vp.visit
         where v.started_at >= p_from and v.started_at < p_to
         group by vp.person
      ),
      page as (
        select * from picked order by last_at desc, person limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', p.person, 'name', f.full_name, 'email', f.email, 'phone', f.phone,
                   'visits', p.visits, 'lastAt', p.last_at, 'steps', p.steps
                 ) order by p.last_at desc, p.person)
            from page p join public.profiles f on f.id = p.person
        ), '[]'::jsonb)
      )
    );
  end if;

  if p_list = 'interested' then
    return (
      with picked as (
        select * from public.interested_people(p_from, p_to)
      ),
      page as (
        select * from picked order by started_at desc, person limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', p.person, 'name', f.full_name, 'email', f.email, 'phone', f.phone, 'locale', f.locale,
                   'visit', p.visit, 'startedAt', p.started_at, 'lastAt', p.last_at, 'steps', p.steps, 'service', p.service
                 ) order by p.started_at desc, p.person)
            from page p join public.profiles f on f.id = p.person
        ), '[]'::jsonb)
      )
    );
  end if;

  raise exception 'unknown list' using errcode = '22023';
end;
$$;

revoke execute on function public.insights_rows(text, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.insights_rows(text, timestamptz, timestamptz, integer, integer) to authenticated;
