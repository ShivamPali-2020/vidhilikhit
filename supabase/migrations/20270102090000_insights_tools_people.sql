-- Insights Step 3.2: free tools, Rashifal and each person's journey
-- (docs/dashboard/SKILL.md → Insights; the tracking: docs/dashboard/insights-tracking.md).
--
-- * Two new steps the tools say: `tool_used` (a result) and `pdf` (its PDF
--   downloaded), each with the tool as its detail. What was typed is never sent.
-- * `tool_of_path()` / `rashi_of_path()`: a free tool's pages, and a Rashifal
--   sign's page as "period|rashi" (equal to `toolOfPath` / `rashiOfPath` in
--   src/lib/insights/journey.ts; a test checks).
-- * `visit_left()`: a leave beacon moves the visit's last moment, so its last
--   page gets a time.
-- * `site_days.tools` / `rashis`: each day's visitors per tool (opened, used,
--   PDF) and per Rashifal sign, for periods older than the visits.
-- * `insights_tools()`: each tool's funnel (opened → got a result → PDF →
--   booked), Rashifal's signs, the period before, and the follow-up list;
--   `insights_tool_people()`: that list in full.
-- * `insights_person()`: one person's visits as a timeline (by browser, or by
--   account when signed in); `insights_recent_visitors()`: the latest people.
--
-- 20270101090000_insights_alerts.sql is applied, so it isn't edited.

-- ---------------------------------------------------------------------------
-- Steps and the tools' pages
-- ---------------------------------------------------------------------------

create or replace function public.journey_steps()
returns table (step text, flag integer)
language sql
immutable
set search_path = ''
as $$
  values ('consultations', 1), ('consultation', 2), ('book', 4), ('time', 8), ('details', 16), ('contact', 32),
         ('pay', 64), ('paid', 128), ('failed', 256), ('whatsapp', 512), ('call', 1024), ('tool', 2048),
         ('code', 4096), ('code_ok', 8192), ('code_bad', 16384), ('plan', 32768), ('booked', 65536),
         ('tool_used', 131072), ('pdf', 262144);
$$;

-- The free tools in the order Insights shows them.
create or replace function public.free_tools()
returns table (tool text, at integer)
language sql
immutable
set search_path = ''
as $$
  values ('kundli', 1), ('milan', 2), ('manglik', 3), ('panchang', 4), ('rashifal', 5);
$$;

-- The free tool a page belongs to, or null.
create or replace function public.tool_of_path(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case substring(p_path from '^/(?:en|hi|mr)/([a-z-]+)/')
           when 'kundli' then 'kundli'
           when 'kundli-matching' then 'milan'
           when 'manglik-dosha' then 'manglik'
           when 'panchang' then 'panchang'
           when 'horoscope' then 'rashifal'
         end;
$$;

-- A Rashifal sign's page as "period|rashi" ("weekly|mesh"), or null.
create or replace function public.rashi_of_path(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select m[1] || '|' || m[2]
    from (select regexp_match(p_path, '^/(?:en|hi|mr)/horoscope/(today|tomorrow|weekly|monthly)/([a-z]+)/$') as m) x
   where m is not null;
$$;

-- What a visit did with the free tools, in order: `opened` (a tool's page),
-- `used` (a result; for Rashifal, a sign's page, with "period|rashi" as its
-- detail) and `pdf`.
create or replace function public.visit_tool_marks(p_events jsonb)
returns table (n bigint, tool text, kind text, detail text)
language sql
immutable
set search_path = ''
as $$
  select x.n, public.tool_of_path(x.e ->> 2), 'opened', null::text
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) with ordinality as x(e, n)
   where x.e ->> 1 = 'view' and public.tool_of_path(x.e ->> 2) is not null
  union all
  select x.n, 'rashifal', 'used', public.rashi_of_path(x.e ->> 2)
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) with ordinality as x(e, n)
   where x.e ->> 1 = 'view' and public.rashi_of_path(x.e ->> 2) is not null
  union all
  select x.n, x.e ->> 2, case x.e ->> 1 when 'pdf' then 'pdf' else 'used' end, null::text
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) with ordinality as x(e, n)
   where x.e ->> 1 in ('tool_used', 'pdf') and x.e ->> 2 in (select t.tool from public.free_tools() t where t.tool <> 'rashifal');
$$;

-- ---------------------------------------------------------------------------
-- Leaving
-- ---------------------------------------------------------------------------

-- A leave beacon (the page hidden with nothing new): the visit's last moment
-- is now, for a visit still going (heard from in the last 35 minutes) and at
-- most a day long. Never starts a visit. The backend calls it.
create or replace function public.visit_left(p_visit uuid, p_visitor uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept integer;
begin
  update public.site_visits v
     set last_at = greatest(v.last_at, least(now(), v.started_at + interval '1 day'))
   where v.id = p_visit and v.visitor = p_visitor and v.last_at > now() - interval '35 minutes';
  get diagnostics kept = row_count;
  return kept > 0;
end;
$$;

revoke execute on function public.visit_left(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Daily totals
-- ---------------------------------------------------------------------------

alter table public.site_days
  add column tools jsonb not null default '{}'::jsonb,
  add column rashis jsonb not null default '{}'::jsonb;

comment on column public.site_days.tools is '{ tool: { opened, used, pdf } } visitors that day (free_tools(); Rashifal''s used = read a sign). Results and PDFs are counted from Insights Step 3.2.';
comment on column public.site_days.rashis is '{ "period|rashi": visitors who read that sign''s Rashifal } that day.';

-- As before (20261221090000_utm_tracking.sql), plus the tools and Rashifal's signs.
create or replace function public.roll_site_day(p_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.site_visits v where v.day = p_day) then
    return;
  end if;
  insert into public.site_days as d (day, visitors, new_visitors, visits, views, steps, sources, campaigns, mediums, landings, pages, services, devices, langs, cities, tools, rashis, rolled_at)
  with visits as (
    select v.* from public.site_visits v where v.day = p_day
  ),
  viewed as (
    select w.id, e ->> 2 as path
      from visits w, jsonb_array_elements(w.events) e
     where e ->> 1 = 'view'
  ),
  looked as (
    select distinct w.id, substring(w.path from '^/(?:en|hi|mr)/(?:services|book)/([a-z0-9-]+)/$') as slug
      from viewed w
  ),
  marks as (
    select w.visitor, m.tool, m.kind, m.detail from visits w, lateral public.visit_tool_marks(w.events) m
  )
  select p_day,
         (select count(distinct visitor) from visits),
         (select count(distinct visitor) from visits where new_visitor),
         (select count(*) from visits),
         (select coalesce(sum(views), 0) from visits),
         (select jsonb_object_agg(s.step, (select count(distinct v.visitor) from visits v where (v.steps & s.flag) <> 0)) from public.journey_steps() s)
           || jsonb_build_object('looked', (select count(distinct v.visitor) from visits v where (v.steps & 7) <> 0)),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select source as k, count(*) as n from visits group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select campaign as k, count(*) as n from visits where campaign is not null group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select coalesce(medium, 'none') as k, count(*) as n from visits group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select landing as k, count(*) as n from visits group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select path as k, count(*) as n from viewed where path is not null group by 1) x),
         (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select slug as k, count(*) as n from looked where slug is not null and slug <> 'status' group by 1) x),
         (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select device as k, count(*) as n from visits group by 1) x),
         (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select lang as k, count(*) as n from visits group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(k, n), '{}'::jsonb), 20) from (select city as k, count(*) as n from visits where city is not null group by 1) x),
         (select coalesce(jsonb_object_agg(t.tool, jsonb_build_object(
                   'opened', (select count(distinct m.visitor) from marks m where m.tool = t.tool),
                   'used', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind in ('used', 'pdf')),
                   'pdf', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'pdf'))), '{}'::jsonb)
            from (select distinct m.tool from marks m) t),
         (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb)
            from (select m.detail as k, count(distinct m.visitor) as n from marks m where m.tool = 'rashifal' and m.kind = 'used' group by 1) x),
         now()
  on conflict (day) do update set
    visitors = excluded.visitors,
    new_visitors = excluded.new_visitors,
    visits = excluded.visits,
    views = excluded.views,
    steps = excluded.steps,
    sources = excluded.sources,
    campaigns = excluded.campaigns,
    mediums = excluded.mediums,
    landings = excluded.landings,
    pages = excluded.pages,
    services = excluded.services,
    devices = excluded.devices,
    langs = excluded.langs,
    cities = excluded.cities,
    tools = excluded.tools,
    rashis = excluded.rashis,
    rolled_at = excluded.rolled_at;
end;
$$;

-- The days still kept visit by visit get their tools now (the same visits, so the rest is unchanged).
do $$
declare
  d date;
begin
  for d in select distinct v.day from public.site_visits v loop
    perform public.roll_site_day(d);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- The Free tools card
-- ---------------------------------------------------------------------------

-- A period's tools: each tool's visitors who opened it, got a result, took
-- the PDF, and (while visits are kept) booked in that visit or a later one in
-- the period; and Rashifal's signs read. Older periods from the daily totals
-- (no booked).
create or replace function public.tool_counts(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_from >= public.visits_kept_from() then
    return (
      with picked as (
        select v.visitor, v.started_at, v.events from public.site_visits v where v.started_at >= p_from and v.started_at < p_to
      ),
      marks as (
        select p.visitor, p.started_at, m.tool, m.kind, m.detail from picked p, lateral public.visit_tool_marks(p.events) m
      ),
      booked as (
        select v.visitor, v.started_at from public.site_visits v
         where v.started_at >= p_from and v.started_at < p_to and (v.steps & 65664) <> 0
      )
      select jsonb_build_object(
        'exact', true,
        'tools', (select jsonb_agg(jsonb_build_object(
                           'key', t.tool,
                           'opened', (select count(distinct m.visitor) from marks m where m.tool = t.tool),
                           'used', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind in ('used', 'pdf')),
                           'pdf', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'pdf'),
                           'booked', (select count(distinct m.visitor) from marks m
                                       where m.tool = t.tool
                                         and exists (select 1 from booked b where b.visitor = m.visitor and b.started_at >= m.started_at)))
                         order by t.at)
                    from public.free_tools() t),
        'rashis', (select coalesce(jsonb_agg(jsonb_build_object('key', r.k, 'visitors', r.n) order by r.n desc, r.k), '[]'::jsonb)
                     from (select m.detail as k, count(distinct m.visitor) as n from marks m
                            where m.tool = 'rashifal' and m.kind = 'used' group by 1) r)
      )
    );
  end if;
  return (
    with days as (
      select d.tools, d.rashis from public.site_days d
       where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day <= public.ist_last_day(p_to)
    )
    select jsonb_build_object(
      'exact', false,
      'tools', (select jsonb_agg(jsonb_build_object(
                         'key', t.tool,
                         'opened', (select coalesce(sum((d.tools -> t.tool ->> 'opened')::integer), 0) from days d),
                         'used', (select coalesce(sum((d.tools -> t.tool ->> 'used')::integer), 0) from days d),
                         'pdf', (select coalesce(sum((d.tools -> t.tool ->> 'pdf')::integer), 0) from days d),
                         'booked', null)
                       order by t.at)
                  from public.free_tools() t),
      'rashis', (select coalesce(jsonb_agg(jsonb_build_object('key', r.k, 'visitors', r.n) order by r.n desc, r.k), '[]'::jsonb)
                   from (select e.key as k, sum(e.value::integer) as n from days d, jsonb_each_text(d.rashis) e group by 1) r)
    )
  );
end;
$$;

revoke execute on function public.tool_counts(timestamptz, timestamptz) from public, anon, authenticated;

-- Signed-in clients whose latest visit in the period used a tool (a result, a
-- PDF or a Rashifal sign) and who haven't booked or bought a plan since; the
-- team left out. `did`: used or pdf; `detail`: the Rashifal sign read.
create or replace function public.tool_people(p_from timestamptz, p_to timestamptz)
returns table (person uuid, visit uuid, started_at timestamptz, last_at timestamptz, steps integer, tool text, did text, detail text)
language sql
stable
security definer
set search_path = ''
as $$
  with marked as (
    select vp.person, v.id, v.started_at, v.last_at, v.steps, m.n, m.tool, m.kind, m.detail
      from public.visit_people vp
      join public.site_visits v on v.id = vp.visit
      cross join lateral public.visit_tool_marks(v.events) m
     where v.started_at >= p_from and v.started_at < p_to and m.kind in ('used', 'pdf')
  ),
  latest as (
    select distinct on (k.person) k.* from marked k order by k.person, k.started_at desc, (k.kind = 'pdf') desc, k.n desc
  )
  select l.person, l.id, l.started_at, l.last_at, l.steps, l.tool, l.kind, l.detail
    from latest l
    join public.profiles p on p.id = l.person
   where not public.is_team_email(p.email)
     and not exists (select 1 from public.bookings b
                      where b.contact_email = lower(p.email) and b.created_at >= l.started_at
                        and (b.status not in ('held', 'expired') or (b.status = 'held' and b.made_by is not null)))
     and not exists (select 1 from public.plan_orders o
                      where lower(o.email) = lower(p.email) and o.created_at >= l.started_at and o.status = 'paid');
$$;

revoke execute on function public.tool_people(timestamptz, timestamptz) from public, anon, authenticated;

-- The Free tools card (owners and the team): the period, the period before
-- (its tools only) and the follow-up list's five latest.
create or replace function public.insights_tools(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz default null, p_prev_to timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  now_counts jsonb;
begin
  perform public.insights_check(p_from, p_to);
  now_counts := public.tool_counts(p_from, p_to);
  return now_counts || jsonb_build_object(
    'before', case when p_prev_from is not null and p_prev_to is not null and p_prev_to > p_prev_from
                   then public.tool_counts(p_prev_from, p_prev_to) -> 'tools' end,
    'follow', (
      with picked as (select * from public.tool_people(p_from, p_to))
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', x.person, 'name', x.full_name, 'email', x.email, 'phone', x.phone, 'locale', x.locale,
                   'visit', x.visit, 'startedAt', x.started_at, 'tool', x.tool, 'did', x.did, 'detail', x.detail
                 ) order by x.started_at desc, x.person)
            from (select p.*, f.full_name, f.email, f.phone, f.locale
                    from picked p join public.profiles f on f.id = p.person
                   order by p.started_at desc, p.person limit 5) x
        ), '[]'::jsonb)
      )
    )
  );
end;
$$;

-- The follow-up list in full, newest first (paged; `p_limit` up to 2,000 for Download CSV).
create or replace function public.insights_tool_people(p_from timestamptz, p_to timestamptz, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  size integer := least(greatest(coalesce(p_limit, 50), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.insights_check(p_from, p_to);
  return (
    with picked as (select * from public.tool_people(p_from, p_to)),
    page as (select * from picked order by started_at desc, person limit size offset skip)
    select jsonb_build_object(
      'total', (select count(*) from picked),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.person, 'name', f.full_name, 'email', f.email, 'phone', f.phone, 'locale', f.locale,
                 'visit', p.visit, 'startedAt', p.started_at, 'lastAt', p.last_at, 'steps', p.steps,
                 'tool', p.tool, 'did', p.did, 'detail', p.detail
               ) order by p.started_at desc, p.person)
          from page p join public.profiles f on f.id = p.person
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- A person's journey
-- ---------------------------------------------------------------------------

-- One person's visits (owners and the team), newest first, at most 100, from
-- a visit (tapped in a list) or a client's email (their page). A person is a
-- signed-in account when the visit is linked to one, or its browser's visits
-- are linked to exactly one; then it's that account's visits on any browser
-- plus their browsers' visits made signed out. Otherwise the browser's visits
-- not linked to anyone. Visits are kept 90 days.
create or replace function public.insights_person(p_visit uuid default null, p_email text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  account uuid;
  browser uuid;
  browsers uuid[];
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (p_visit is null) = (p_email is null) then
    raise exception 'give a visit or an email' using errcode = '22023';
  end if;

  if p_visit is not null then
    select v.visitor into browser from public.site_visits v where v.id = p_visit;
    if browser is null then
      return null;
    end if;
    select vp.person into account from public.visit_people vp where vp.visit = p_visit;
    if account is null then
      select min(vp.person::text)::uuid into account
        from public.visit_people vp join public.site_visits v on v.id = vp.visit
       where v.visitor = browser
      having count(distinct vp.person) = 1;
    end if;
  else
    select p.id into account from public.profiles p where lower(p.email) = lower(btrim(p_email));
    if account is null then
      return null;
    end if;
  end if;

  select array_agg(distinct x.visitor) into browsers
    from (select browser as visitor where browser is not null
          union
          select v.visitor from public.visit_people vp join public.site_visits v on v.id = vp.visit where account is not null and vp.person = account) x;
  if browsers is null then
    return null;
  end if;

  return (
    with mine as (
      select v.* from public.site_visits v
        left join public.visit_people vp on vp.visit = v.id
       where v.visitor = any(browsers)
         and (vp.person is null or vp.person = account)
    ),
    shown as (
      select * from mine order by started_at desc, id limit 100
    ),
    first_visit as (
      select * from mine order by started_at, id limit 1
    ),
    latest as (
      select * from mine order by started_at desc, id limit 1
    )
    select jsonb_build_object(
      'person', (select jsonb_build_object('id', f.id, 'name', f.full_name, 'email', f.email, 'phone', f.phone)
                   from public.profiles f where f.id = account),
      'ref', (select l.ref from latest l),
      'browsers', coalesce(array_length(browsers, 1), 0),
      'visits', (select count(*) from mine),
      'views', (select coalesce(sum(m.views), 0) from mine m),
      'seconds', (select coalesce(sum(extract(epoch from (m.last_at - m.started_at)))::integer, 0) from mine m),
      'firstAt', (select f.started_at from first_visit f),
      'lastAt', (select max(m.last_at) from mine m),
      'newVisitor', (select bool_or(m.new_visitor) from mine m),
      'steps', (select coalesce(bit_or(m.steps), 0) from mine m),
      'first', (select jsonb_build_object('source', f.source, 'medium', f.medium, 'campaign', f.campaign, 'link', f.link,
                                          'linkName', (select k.name from public.marketing_links k where k.id = f.link), 'landing', f.landing)
                  from first_visit f),
      'device', (select l.device from latest l),
      'city', (select l.city from latest l),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', s.id, 'startedAt', s.started_at, 'lastAt', s.last_at, 'newVisitor', s.new_visitor,
                 'source', s.source, 'medium', s.medium, 'campaign', s.campaign, 'content', s.content, 'link', s.link,
                 'linkName', (select k.name from public.marketing_links k where k.id = s.link),
                 'landing', s.landing, 'device', s.device, 'lang', s.lang, 'city', s.city,
                 'views', s.views, 'steps', s.steps, 'events', s.events,
                 'booking', (select jsonb_build_object('id', b.id, 'service', b.service_slug, 'status', b.status)
                               from public.bookings b where b.visit_id = s.id order by b.created_at desc limit 1)
               ) order by s.started_at desc, s.id)
          from shown s
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- The latest people in a period (owners and the team), one row each, newest
-- first, narrowed like the Journey tab (source, device); paged.
create or replace function public.insights_recent_visitors(
  p_from timestamptz,
  p_to timestamptz,
  p_source text default null,
  p_device text default null,
  p_limit integer default 20,
  p_offset integer default 0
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
begin
  perform public.insights_check(p_from, p_to);
  if dev is not null and dev not in ('mobile', 'tablet', 'desktop') then
    raise exception 'bad device' using errcode = '22023';
  end if;
  return (
    with picked as (
      select v.* from public.site_visits v
       where v.started_at >= p_from and v.started_at < p_to
         and (src is null or v.source = src) and (dev is null or v.device = dev)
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
                 'visitor', g.visitor, 'visit', l.id, 'lastAt', l.last_at, 'visits', g.visits, 'views', g.views,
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

revoke execute on function public.insights_tools(timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
revoke execute on function public.insights_tool_people(timestamptz, timestamptz, integer, integer) from public, anon;
revoke execute on function public.insights_person(uuid, text) from public, anon;
revoke execute on function public.insights_recent_visitors(timestamptz, timestamptz, text, text, integer, integer) from public, anon;
grant execute on function public.insights_tools(timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
grant execute on function public.insights_tool_people(timestamptz, timestamptz, integer, integer) to authenticated;
grant execute on function public.insights_person(uuid, text) to authenticated;
grant execute on function public.insights_recent_visitors(timestamptz, timestamptz, text, text, integer, integer) to authenticated;
