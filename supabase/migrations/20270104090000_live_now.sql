-- Live now (docs/dashboard/signed-in-and-live-plan.md → B; the tracking:
-- docs/dashboard/insights-tracking.md → Live now).
--
-- `site_visits.seen_at`: when the browser last said anything about the visit,
-- pings included (null once it left). Every beacon sets it (a trigger, so
-- `record_visit_events()` stays as it is); a ping (`visit_seen()`) sets only
-- it, so pings never make a visit longer or show in journeys and numbers; a
-- leave beacon (`visit_left()`, replaced) clears it. Live = seen in the last
-- 2 minutes. `insights_live()` (the Live page, Insights' strip, Home's card)
-- and `insights_live_count()` (the menu's badge), staff only.
-- `insights_recent_visitors()` gains a search (name, email or website code)
-- and signed-in only, and says when each was last seen.
--
-- 20270102090000_insights_tools_people.sql is applied, so it isn't edited.

alter table public.site_visits add column seen_at timestamptz;

comment on column public.site_visits.seen_at is
  'When the browser last said anything about this visit, its once-a-minute pings included (null once it left). Live now = seen in the last 2 minutes.';

create index site_visits_seen_at on public.site_visits (seen_at desc) where seen_at is not null;

-- ---------------------------------------------------------------------------
-- Seen: every beacon, every ping; a leave beacon clears it
-- ---------------------------------------------------------------------------

-- A beacon with pages or steps (`record_visit_events()`) marks the visit seen.
-- `visit_left()` says it's leaving (`vl.leaving`), so its own update doesn't.
create or replace function public.site_visit_seen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('vl.leaving', true), '') = '1' then
    return new;
  end if;
  if tg_op = 'INSERT'
     or new.last_at is distinct from old.last_at
     or new.views is distinct from old.views
     or new.steps is distinct from old.steps
     or new.events is distinct from old.events then
    new.seen_at := now();
  end if;
  return new;
end;
$$;

create trigger site_visits_seen
  before insert or update of last_at, views, steps, events on public.site_visits
  for each row execute function public.site_visit_seen();

-- A ping (backend only): the tab is open and showing. Only for a visit still
-- going (a page or step in the last 30 minutes, started within a day); its
-- last moment (`last_at`) stays as it is.
create or replace function public.visit_seen(p_visit uuid, p_visitor uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept integer;
begin
  update public.site_visits v
     set seen_at = now()
   where v.id = p_visit and v.visitor = p_visitor
     and v.last_at > now() - interval '30 minutes'
     and v.started_at > now() - interval '1 day';
  get diagnostics kept = row_count;
  return kept > 0;
end;
$$;

revoke execute on function public.visit_seen(uuid, uuid) from public, anon, authenticated;

-- As before (20270102090000_insights_tools_people.sql), and the visit is no
-- longer seen: they drop out of Live now at once.
create or replace function public.visit_left(p_visit uuid, p_visitor uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept integer;
begin
  perform set_config('vl.leaving', '1', true);
  update public.site_visits v
     set last_at = greatest(v.last_at, least(now(), v.started_at + interval '1 day')),
         seen_at = null
   where v.id = p_visit and v.visitor = p_visitor and v.last_at > now() - interval '35 minutes';
  get diagnostics kept = row_count;
  perform set_config('vl.leaving', '', true);
  return kept > 0;
end;
$$;

revoke execute on function public.visit_left(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Live now
-- ---------------------------------------------------------------------------

-- How many people are on the website now (each browser once): the menu's badge.
create or replace function public.insights_live_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (select count(distinct v.visitor)::integer from public.site_visits v where v.seen_at > now() - interval '2 minutes');
end;
$$;

-- Everyone on the website now, each browser once with its live visit, newest
-- arrival first (100 at most): the page they're on and since when, where
-- they came from, how far they've got and the signed-in client. `today`:
-- visitors today (India day), for Home's quiet line.
create or replace function public.insights_live()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (
    with live as (
      select distinct on (v.visitor) v.*
        from public.site_visits v
       where v.seen_at > now() - interval '2 minutes'
       order by v.visitor, v.seen_at desc
    ),
    picked as (
      select * from live order by started_at desc, id limit 100
    )
    select jsonb_build_object(
      'count', (select count(*) from live),
      'today', (select count(distinct v.visitor) from public.site_visits v where v.day = today),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'visitor', l.visitor, 'visit', l.id, 'startedAt', l.started_at, 'seenAt', l.seen_at,
                 'page', coalesce(p.path, l.landing),
                 'pageAt', l.started_at + make_interval(secs => coalesce(p.at, 0)::double precision),
                 'views', l.views, 'steps', l.steps, 'newVisitor', l.new_visitor,
                 'source', l.source, 'linkName', (select k.name from public.marketing_links k where k.id = l.link),
                 'device', l.device, 'city', l.city,
                 'person', (select jsonb_build_object('id', f.id, 'name', f.full_name, 'email', f.email)
                              from public.visit_people vp join public.profiles f on f.id = vp.person
                             where vp.visit = l.id)
               ) order by l.started_at desc, l.id)
          from picked l
          left join lateral (
            select e ->> 2 as path, (e ->> 0)::numeric as at
              from jsonb_array_elements(l.events) with ordinality as x(e, n)
             where e ->> 1 = 'view'
             order by n desc
             limit 1
          ) p on true
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Recent visitors: search and signed-in only
-- ---------------------------------------------------------------------------

drop function public.insights_recent_visitors(timestamptz, timestamptz, text, text, integer, integer);

-- As before (one row per browser, newest first, narrowed by source and
-- device), and: `p_signed` keeps browsers with a signed-in visit in the
-- period; `p_search` keeps those whose signed-in client's name or email has
-- it, or whose website code is it ("VL-7K2QM8", "7k2qm8"; an older 4-character
-- code matches the start of today's). Each row says when it
-- was last seen (`seenAt`, null once it left).
create or replace function public.insights_recent_visitors(
  p_from timestamptz,
  p_to timestamptz,
  p_source text default null,
  p_device text default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_signed boolean default false,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  size integer := least(greatest(coalesce(p_limit, 20), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
  src text := nullif(lower(btrim(coalesce(p_source, ''))), '');
  dev text := nullif(btrim(coalesce(p_device, '')), '');
  find text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  code text;
begin
  perform public.insights_check(p_from, p_to);
  if dev is not null and dev not in ('mobile', 'tablet', 'desktop') then
    raise exception 'bad device' using errcode = '22023';
  end if;
  if find is not null then
    find := left(find, 80);
    code := 'VL-' || upper(regexp_replace(find, '^vl[\s-]?', ''));
  end if;
  return (
    with visits as (
      select v.* from public.site_visits v
       where v.started_at >= p_from and v.started_at < p_to
         and (src is null or v.source = src) and (dev is null or v.device = dev)
    ),
    named as (
      select w.visitor, f.full_name, f.email
        from visits w
        join public.visit_people vp on vp.visit = w.id
        join public.profiles f on f.id = vp.person
    ),
    picked as (
      select w.* from visits w
       where (not coalesce(p_signed, false) or w.visitor in (select n.visitor from named n))
         and (find is null
              or w.ref = code
              or (char_length(code) = 7 and left(w.ref, 7) = code)
              or w.visitor in (select n.visitor from named n
                                where strpos(lower(coalesce(n.full_name, '')), find) > 0 or strpos(lower(n.email), find) > 0))
    ),
    people as (
      select p.visitor, max(p.started_at) as last_started, count(*) as visits, sum(p.views) as views,
             bit_or(p.steps) as steps, bool_or(p.new_visitor) as new_visitor
        from picked p group by p.visitor
    ),
    page as (
      select * from people order by last_started desc, visitor limit size offset skip
    )
    select jsonb_build_object(
      'total', (select count(*) from people),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'visitor', g.visitor, 'visit', l.id, 'lastAt', l.last_at, 'seenAt', l.seen_at, 'visits', g.visits, 'views', g.views,
                 'steps', g.steps, 'newVisitor', g.new_visitor, 'source', l.source, 'device', l.device, 'city', l.city,
                 'person', (select jsonb_build_object('id', f.id, 'name', f.full_name, 'email', f.email)
                              from public.visit_people vp join public.profiles f on f.id = vp.person
                              join picked q on q.id = vp.visit
                             where q.visitor = g.visitor order by q.started_at desc limit 1)
               ) order by g.last_started desc, g.visitor)
          from page g
          cross join lateral (select * from picked p where p.visitor = g.visitor order by p.started_at desc, p.id limit 1) l
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.insights_live_count() from public, anon;
revoke execute on function public.insights_live() from public, anon;
revoke execute on function public.insights_recent_visitors(timestamptz, timestamptz, text, text, integer, integer, boolean, text) from public, anon;
grant execute on function public.insights_live_count() to authenticated;
grant execute on function public.insights_live() to authenticated;
grant execute on function public.insights_recent_visitors(timestamptz, timestamptz, text, text, integer, integer, boolean, text) to authenticated;
