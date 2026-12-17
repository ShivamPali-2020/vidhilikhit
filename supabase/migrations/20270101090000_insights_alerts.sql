-- Insights Step 3.1: the Monday email and urgent pushes
-- (docs/dashboard/insights-step-3.1-plan.md).
--
-- * The Team page's alert settings on `admin_emails`: the Monday email (owners
--   only, on by default) and its language, and urgent alerts (everyone, on).
-- * `insights_alerts_sent`: each alert goes once (a week's email per owner, a
--   problem's push), claimed before it's sent.
-- * `insights_weekly()`: a week's numbers against the week before, what the
--   findings are chosen from, and the to-dos (the backend's Monday email).
-- * `insights_urgent()`: the facts the urgent pushes are decided from.
-- The backend calls the last three with its secret key; nobody else can.

-- ---------------------------------------------------------------------------
-- The Team page's alert settings
-- ---------------------------------------------------------------------------

alter table public.admin_emails
  add column weekly_email boolean,
  add column weekly_locale text not null default 'en' check (weekly_locale in ('en', 'hi', 'mr')),
  add column urgent_push boolean not null default true;

comment on column public.admin_emails.weekly_email is
  'Gets the Monday Insights email (owners only). Null = the default: on. Team members never get it, whatever this says.';
comment on column public.admin_emails.weekly_locale is 'The Monday email''s language: en, hi or mr.';
comment on column public.admin_emails.urgent_push is 'Gets urgent Insights pushes (payments failing, a request about to expire, no bookings for unusually long).';

-- Owners change anyone's (the "Owners edit the team" policy already limits updates to owners).
grant update (weekly_email, weekly_locale, urgent_push) on table public.admin_emails to authenticated;

-- As before, with the alert settings. `weekly_email` is what applies: on only for owners.
drop function public.team();
create function public.team()
returns table (email text, name text, is_owner boolean, notify boolean, weekly_email boolean, weekly_locale text, urgent_push boolean,
               added_at timestamptz, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.email, a.name, a.is_owner, coalesce(a.notify, a.is_owner), a.is_owner and coalesce(a.weekly_email, true), a.weekly_locale, a.urgent_push,
         a.created_at, signed.last_sign_in_at
  from public.admin_emails a
  left join lateral (
    select max(u.last_sign_in_at) as last_sign_in_at
    from auth.users u
    where lower(u.email) = a.email
      and u.email_confirmed_at is not null
  ) signed on true
  where public.is_owner()
  order by a.is_owner desc, a.created_at, a.email;
$$;

revoke execute on function public.team() from public, anon;
grant execute on function public.team() to authenticated;

-- ---------------------------------------------------------------------------
-- Each alert once
-- ---------------------------------------------------------------------------

create table public.insights_alerts_sent (
  -- weekly: a week's email to one owner (key "<monday>|<email>"); failing,
  -- expiring, quiet: an urgent push about one problem.
  kind text not null check (kind in ('weekly', 'failing', 'expiring', 'quiet')),
  key text not null check (char_length(key) between 1 and 300),
  sent_at timestamptz not null default now(),
  primary key (kind, key)
);

comment on table public.insights_alerts_sent is
  'Insights alerts already sent (the Monday email per owner and week, each urgent push per problem). Backend only; kept 400 days.';

alter table public.insights_alerts_sent enable row level security;
revoke all on table public.insights_alerts_sent from anon, authenticated;

-- Claims an alert: true the first time (send it), false once it's been claimed.
create or replace function public.claim_insights_alert(p_kind text, p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.insights_alerts_sent s where s.sent_at < now() - interval '400 days';
  insert into public.insights_alerts_sent (kind, key) values (p_kind, p_key) on conflict do nothing;
  return found;
end;
$$;

-- Gives a claim back (sending failed), so the next sweep tries again.
create or replace function public.release_insights_alert(p_kind text, p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.insights_alerts_sent s where s.kind = p_kind and s.key = p_key;
$$;

revoke execute on function public.claim_insights_alert(text, text), public.release_insights_alert(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The Monday email's week
-- ---------------------------------------------------------------------------

-- A week (`p_from` to `p_to`, Monday to Monday, India time) against the one
-- before: bookings, money, new clients and visitors (as Pulse counts them);
-- whether it was the best of the last 52 weeks; its top sources and offers;
-- payment failures against the past 8 weeks; drifting clients at its end and
-- start; and the to-dos as they stand now. The team's own emails are left out.
create or replace function public.insights_weekly(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  prev_from timestamptz := p_from - (p_to - p_from);
  exact boolean := prev_from >= public.visits_kept_from();
  now_parts jsonb := public.insights_pulse_parts(p_from, p_to, true, exact);
  before_parts jsonb := public.insights_pulse_parts(prev_from, p_from, true, exact);
  weeks numeric[];
begin
  select array_agg(n) into weeks from (
    select (select count(*) from public.payment_failures f
             where f.at >= p_to - make_interval(days => 7 * (w + 1)) and f.at < p_to - make_interval(days => 7 * w)
               and f.kind <> 'dropped' and not public.is_team_email(f.email))::numeric as n
      from generate_series(1, 8) w
  ) x;

  return (
    with facts_end as (select * from public.client_facts(p_to)),
    facts_start as (select * from public.client_facts(p_from)),
    facts_now as (select * from public.client_facts(now())),
    -- Each earlier week's bookings and money (Monday weeks, India time), for "best of the last 52".
    booking_weeks as (
      select date_trunc('week', b.created_at at time zone 'Asia/Kolkata')::date as week, count(*) as n
        from public.bookings b
       where b.created_at >= p_from - interval '52 weeks' and b.created_at < p_from
         and public.went_through(b.status) and not public.is_team_email(b.contact_email)
       group by 1
    ),
    money_weeks as (
      select date_trunc('week', l.at at time zone 'Asia/Kolkata')::date as week, sum(l.paise) as paise
        from public.money_ledger l
       where l.at >= p_from - interval '52 weeks' and l.at < p_from and not public.is_team_email(l.email)
       group by 1
    ),
    sources as (
      select b.source as key, count(*) as n
        from public.bookings b
       where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
         and b.source is not null and b.source <> 'direct' and not public.is_team_email(b.contact_email)
       group by b.source
    )
    select jsonb_build_object(
      'exact', exact,
      'now', now_parts || jsonb_build_object('newClients', (select count(*) from facts_end f where f.first_at >= p_from and f.first_at < p_to)),
      'before', before_parts || jsonb_build_object('newClients', (select count(*) from facts_end f where f.first_at >= prev_from and f.first_at < p_from)),
      'best', jsonb_build_object(
        'bookings', (select count(*) from booking_weeks) >= 8 and (now_parts ->> 'bookings')::integer >= 3
                    and (now_parts ->> 'bookings')::integer > (select coalesce(max(n), 0) from booking_weeks),
        'money', (select count(*) from money_weeks) >= 8 and (now_parts ->> 'money')::bigint > 0
                 and (now_parts ->> 'money')::bigint > (select coalesce(max(paise), 0) from money_weeks)
      ),
      'sources', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'bookings', s.n) order by s.n desc, s.key)
                             from (select * from sources order by n desc, key limit 3) s), '[]'::jsonb),
      'offers', coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'code', o.code, 'uses', o.uses, 'newClients', o.new_clients)
                                           order by o.new_clients desc, o.uses desc, o.name)
                            from (select * from public.offer_results(p_from, p_to) r where r.uses > 0
                                   order by r.new_clients desc, r.uses desc, r.name limit 3) o), '[]'::jsonb),
      'failures', jsonb_build_object(
        'week', (select count(*) from public.payment_failures f
                  where f.at >= p_from and f.at < p_to and f.kind <> 'dropped' and not public.is_team_email(f.email)),
        'usual', round(coalesce(public.median_of(weeks), 0), 1)
      ),
      'drifting', jsonb_build_object(
        'now', (select count(*) from facts_end f where public.client_stage(f.first_at, f.last_seen, f.ahead_at, p_to, p_to) = 'drifting'),
        'before', (select count(*) from facts_start f where public.client_stage(f.first_at, f.last_seen, f.ahead_at, p_from, p_from) = 'drifting')
      ),
      'todo', jsonb_build_object(
        'requests', (select count(*) from public.bookings b where b.status = 'awaiting_approval' and not public.is_team_email(b.contact_email)),
        'refunds', (select count(*) from public.refunds r where r.status = 'owed'),
        'interested', (select count(*) from public.interested_people(now() - interval '7 days', now())),
        'ending', (select count(*) from public.client_subscriptions s
                    where s.status = 'active' and s.starts_at <= now() and s.ends_at > now() and s.ends_at <= now() + interval '7 days'
                      and not public.is_team_email(s.email)),
        'drifting', (select count(*) from facts_now f where public.client_stage(f.first_at, f.last_seen, f.ahead_at, now(), now()) = 'drifting')
      )
    )
  );
end;
$$;

revoke execute on function public.insights_weekly(timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Urgent pushes
-- ---------------------------------------------------------------------------

-- What the urgent pushes are decided from (the rules: src/lib/insights/urgent.ts):
-- * failing: each gateway's failed tries in the last hour (errors and windows
--   that never opened, not closed ones) and how many people; and how many
--   payments went through in that hour.
-- * expiring: requests whose confirm-by deadline is within 2 hours.
-- * quiet: the last booking that went through, how long bookings have been
--   kept, how many came in the past 8 weeks and their usual gap, and visitors
--   since that booking against the usual day.
-- The team's own emails are left out.
create or replace function public.insights_urgent()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with went as (
    select b.id, b.created_at from public.bookings b
     where public.went_through(b.status) and not public.is_team_email(b.contact_email)
  ),
  last_booking as (select w.id, w.created_at from went w order by w.created_at desc, w.id desc limit 1),
  recent as (
    select w.created_at, w.created_at - lag(w.created_at) over (order by w.created_at) as gap
      from went w where w.created_at >= now() - interval '56 days'
  ),
  since as (select (l.created_at at time zone 'Asia/Kolkata')::date as day from last_booking l)
  select jsonb_build_object(
    'failing', coalesce((
      select jsonb_agg(jsonb_build_object('gateway', g.gateway, 'failed', g.failed, 'people', g.people) order by g.failed desc, g.gateway)
        from (
          select coalesce(nullif(f.provider, ''), 'unknown') as gateway, count(*) as failed, count(distinct f.email) as people
            from public.payment_failures f
           where f.at >= now() - interval '1 hour' and f.kind <> 'dropped' and not public.is_team_email(f.email)
           group by 1
        ) g), '[]'::jsonb),
    'paid', (public.insights_payment_counts(now() - interval '1 hour', now()) ->> 'paid')::integer,
    'expiring', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.contact_name, 'service', b.service_slug, 'startsAt', b.starts_at, 'confirmBy', b.confirm_by)
                       order by b.confirm_by)
        from public.bookings b
       where b.status = 'awaiting_approval' and b.confirm_by > now() and b.confirm_by <= now() + interval '2 hours'
         and not public.is_team_email(b.contact_email)), '[]'::jsonb),
    'quiet', jsonb_build_object(
      'lastId', (select l.id from last_booking l),
      'lastAt', (select l.created_at from last_booking l),
      'keptFrom', (select min(w.created_at) from went w),
      'recent', (select count(*) from recent),
      'usualGapHours', (select round((extract(epoch from percentile_cont(0.5) within group (order by r.gap)) / 3600)::numeric, 1)
                          from recent r where r.gap is not null),
      'visitsFrom', (select min(d.day) from public.site_days d),
      'visitorsSince', (select coalesce(sum(d.visitors), 0) from public.site_days d, since s where d.day > s.day),
      'daysSince', (select public.ist_today() - s.day from since s),
      'usualVisitors', (select round(coalesce(avg(d.visitors), 0), 1) from public.site_days d, since s
                         where d.day <= s.day and d.day > s.day - 56)
    )
  );
$$;

revoke execute on function public.insights_urgent() from public, anon, authenticated;
