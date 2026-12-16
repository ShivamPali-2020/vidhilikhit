-- Insights Step 3, part 1: the Clients tab in the command centre's style
-- (docs/dashboard/insights-step-3-plan.md).
--
-- * A client is an email with a booking that went through (`went_through()`),
--   the team's own emails left out (`is_team_email()`), which the old
--   `insights_clients()` didn't do.
-- * Life stages, as of a moment: New (first booking in the period), Returning
--   (last seen within 6 months, or booked ahead), Drifting (6–12 months),
--   Lapsed (over 12 months). Together they're every client. Last seen = the
--   latest session that has started by then, else when they booked; booked
--   ahead = a booking that went through for a time still to come.
-- * Loyal (the badge's rule) and On a plan (an active plan or pack now) run
--   across the stages.
-- * The come-back grid: each of the last 12 months' new clients, and how many
--   booked again within 1, 2, 3, 6 and 12 months (null until that's passed for
--   the whole month).
-- * Where new clients came from: their first booking's source.
-- * `insights_client_rows()`: the clients behind each stage, badge and cell.

-- ---------------------------------------------------------------------------
-- Each client as of a moment
-- ---------------------------------------------------------------------------

create or replace function public.client_facts(p_at timestamptz)
returns table (email text, name text, phone text, first_at timestamptz, back_at timestamptz, last_seen timestamptz, ahead_at timestamptz, held integer)
language sql
stable
security definer
set search_path = ''
as $$
  with went as (
    select b.contact_email, b.contact_name, b.contact_phone, b.created_at, b.starts_at, b.ends_at, b.status,
           row_number() over (partition by b.contact_email order by b.created_at, b.id) as nth
      from public.bookings b
     where public.went_through(b.status) and b.created_at < p_at and not public.is_team_email(b.contact_email)
  )
  select w.contact_email,
         (array_agg(w.contact_name order by w.created_at desc))[1],
         (array_agg(w.contact_phone order by w.created_at desc) filter (where nullif(btrim(w.contact_phone), '') is not null))[1],
         min(w.created_at),
         min(w.created_at) filter (where w.nth = 2),
         max(case when w.starts_at <= p_at then w.starts_at else w.created_at end),
         min(w.starts_at) filter (where w.starts_at > p_at),
         (count(*) filter (where w.status in ('completed', 'confirmed') and w.ends_at <= p_at))::integer
    from went w
   group by w.contact_email;
$$;

-- A client's life stage at `p_at`; new = first booking since `p_new_from`.
create or replace function public.client_stage(p_first timestamptz, p_last timestamptz, p_ahead timestamptz, p_at timestamptz, p_new_from timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when p_first >= p_new_from then 'new'
           when p_ahead is not null or p_last >= p_at - interval '6 months' then 'returning'
           when p_last >= p_at - interval '12 months' then 'drifting'
           else 'lapsed'
         end;
$$;

-- Clients with an active plan or credit pack now (the team's own left out).
create or replace function public.on_plan_emails()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct s.email from public.client_subscriptions s
   where s.status = 'active' and s.starts_at <= now() and s.ends_at > now() and not public.is_team_email(s.email);
$$;

-- Where a booking came from, as one word: its website source, else the team or untracked.
create or replace function public.booking_origin(p_source text, p_made_by uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_source, case when p_made_by is not null then 'team' else 'untracked' end);
$$;

revoke execute on function public.client_facts(timestamptz) from public, anon, authenticated;
revoke execute on function public.on_plan_emails() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Insights → Clients
-- ---------------------------------------------------------------------------

create or replace function public.insights_clients(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  at_end timestamptz := least(p_to, now());
  at_start timestamptz := least(p_prev_to, now());
  first_month date := (date_trunc('month', public.ist_today()::timestamp) - interval '11 months')::date;
begin
  perform public.insights_check(p_from, p_to);
  return (
    with now_facts as (select * from public.client_facts(at_end)),
    start_facts as (select * from public.client_facts(at_start)),
    went as (
      select b.contact_email as email, b.created_at, b.locale, b.source, b.made_by,
             row_number() over (partition by b.contact_email order by b.created_at, b.id) as nth
        from public.bookings b
       where public.went_through(b.status) and b.created_at < p_to and not public.is_team_email(b.contact_email)
    ),
    inside as (select * from went where created_at >= p_from),
    firsts as (select * from went where nth = 1),
    before as (
      select b.contact_email as email, b.created_at from public.bookings b
       where public.went_through(b.status) and b.created_at >= p_prev_from and b.created_at < p_prev_to and not public.is_team_email(b.contact_email)
    ),
    cohort as (
      select (date_trunc('month', f.first_at at time zone 'Asia/Kolkata'))::date as month, f.first_at, f.back_at
        from public.client_facts(now()) f
       where f.first_at >= public.ist_start(first_month)
    ),
    months as (
      select g::date as month from generate_series(first_month::timestamp, date_trunc('month', public.ist_today()::timestamp), interval '1 month') g
    ),
    held_in as (
      select b.contact_email as email, count(*)::integer as sessions
        from public.bookings b
       where public.session_held(b.status, b.ends_at) and b.starts_at >= p_from and b.starts_at < p_to and not public.is_team_email(b.contact_email)
       group by b.contact_email
    ),
    spent as (
      select l.email, sum(l.paise)::bigint as paise
        from public.money_ledger l
       where owner and l.at >= p_from and l.at < p_to and l.email is not null and not public.is_team_email(l.email)
       group by l.email
    ),
    top as (
      select coalesce(s.email, h.email) as email, coalesce(h.sessions, 0) as sessions, s.paise
        from spent s full join held_in h on h.email = s.email
       order by case when owner then coalesce(s.paise, 0) else 0 end desc, coalesce(h.sessions, 0) desc, coalesce(s.email, h.email)
       limit 10
    )
    select jsonb_build_object(
      'stages', jsonb_build_object(
        'now', (select jsonb_build_object(
                  'new', count(*) filter (where k = 'new'), 'returning', count(*) filter (where k = 'returning'),
                  'drifting', count(*) filter (where k = 'drifting'), 'lapsed', count(*) filter (where k = 'lapsed'))
                  from (select public.client_stage(first_at, last_seen, ahead_at, at_end, p_from) as k from now_facts) s),
        'before', (select jsonb_build_object(
                  'new', count(*) filter (where k = 'new'), 'returning', count(*) filter (where k = 'returning'),
                  'drifting', count(*) filter (where k = 'drifting'), 'lapsed', count(*) filter (where k = 'lapsed'))
                  from (select public.client_stage(first_at, last_seen, ahead_at, at_start, p_prev_from) as k from start_facts) s)
      ),
      'badges', jsonb_build_object(
        'loyal', (select count(*) from public.loyal_email_set() e where not public.is_team_email(e)),
        'onPlan', (select count(*) from public.on_plan_emails())
      ),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'new', s.fresh, 'returning', s.back) order by s.bucket)
          from (
            select public.insights_bucket(created_at, p_unit) as bucket,
                   (count(distinct email) filter (where nth = 1))::integer as fresh,
                   (count(distinct email) filter (where nth > 1))::integer as back
              from inside group by 1
          ) s
      ), '[]'::jsonb),
      'seriesBefore', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'clients', s.n) order by s.bucket)
          from (select public.insights_bucket(created_at, p_unit) as bucket, count(distinct email)::integer as n from before group by 1) s
      ), '[]'::jsonb),
      'cohorts', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'month', m.month,
                 'clients', (select count(*) from cohort c where c.month = m.month),
                 'back', (select jsonb_agg(
                            case when public.ist_start((m.month + make_interval(months => n + 1))::date) <= now()
                                 then (select count(*) from cohort c where c.month = m.month and c.back_at < c.first_at + make_interval(months => n)) end
                            order by n)
                            from unnest(array[1, 2, 3, 6, 12]) n)
               ) order by m.month desc)
          from months m
      ), '[]'::jsonb),
      'origins', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.key, 'count', s.n) order by s.n desc, s.key)
          from (select public.booking_origin(source, made_by) as key, count(*)::integer as n from firsts where created_at >= p_from group by 1) s
      ), '[]'::jsonb),
      'top', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'email', t.email, 'name', coalesce(f.name, ''), 'sessions', t.sessions,
                 'paise', case when owner then coalesce(t.paise, 0) end))
          from top t left join now_facts f on f.email = t.email
      ), '[]'::jsonb),
      'everClients', (select count(*) from now_facts),
      'repeatClients', (select count(*) from now_facts where back_at is not null),
      'daysToReturn', (select round((percentile_cont(0.5) within group (order by extract(epoch from (back_at - first_at)) / 86400.0))::numeric, 0)
                         from now_facts where back_at is not null),
      'langs', coalesce((select jsonb_object_agg(locale, n) from (select locale, count(*) as n from firsts where created_at >= p_from group by locale) l), '{}'::jsonb),
      'signups', (select count(*) from public.profiles p where (p.added_at is null or p.added_at > p.created_at) and p.created_at >= p_from and p.created_at < p_to
                    and not public.is_team_email(p.email)),
      'added', (select count(*) from public.profiles p where p.added_at >= p_from and p.added_at < p_to)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The clients behind a number
-- ---------------------------------------------------------------------------

-- `p_list`: new, returning, drifting, lapsed (their stage at the period's end),
-- loyal, onPlan (now), or cohort (`p_month`'s new clients, with when they came
-- back). `p_limit` up to 2,000 (Download CSV, an offer or a campaign for them).
-- `subscribed` counts those who get marketing emails. Money (all they've paid,
-- less refunds) is null for the team.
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
  if p_list not in ('new', 'returning', 'drifting', 'lapsed', 'loyal', 'onPlan', 'cohort') then
    raise exception 'unknown list' using errcode = '22023';
  end if;
  if p_list = 'cohort' and p_month is null then
    raise exception 'which month' using errcode = '22023';
  end if;

  return (
    with facts as (
      select * from public.client_facts(case when p_list in ('new', 'returning', 'drifting', 'lapsed') then at_end else now() end)
    ),
    picked as (
      select coalesce(f.email, e.email) as email, f.name, f.phone, f.first_at, f.back_at, f.last_seen, f.ahead_at, coalesce(f.held, 0) as held
        from facts f
        full join (
          select x as email from public.loyal_email_set() x where p_list = 'loyal' and not public.is_team_email(x)
          union
          select x from public.on_plan_emails() x where p_list = 'onPlan'
        ) e on e.email = f.email
       where case
               when p_list in ('new', 'returning', 'drifting', 'lapsed') then f.email is not null and public.client_stage(f.first_at, f.last_seen, f.ahead_at, at_end, p_from) = p_list
               when p_list = 'cohort' then (date_trunc('month', f.first_at at time zone 'Asia/Kolkata'))::date = p_month
               else e.email is not null
             end
    ),
    page as (
      select * from picked
       order by case when p_list in ('new', 'cohort') then first_at else last_seen end desc nulls last, email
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
                 'paise', case when owner then (select coalesce(sum(l.paise), 0) from public.money_ledger l where l.email = p.email) end
               ) order by case when p_list in ('new', 'cohort') then p.first_at else p.last_seen end desc nulls last, p.email)
          from page p
          left join lateral (select f.full_name, f.phone from public.profiles f where f.email = p.email limit 1) pr on true
          left join public.email_subscribers s on s.email = p.email
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.insights_client_rows(text, timestamptz, timestamptz, date, integer, integer) from public, anon;
grant execute on function public.insights_client_rows(text, timestamptz, timestamptz, date, integer, integer) to authenticated;
