-- The free tools' corner nudge card (docs/sections/kundli-tool/SKILL.md →
-- Nudges → The corner card; docs/dashboard/SKILL.md → Insights → Free tools).
--
-- * Three new steps the website says, each with the tool as its detail:
--   `nudged` (1048576, the card slid up), `nudge_ask` (2097152, its Ask on
--   WhatsApp tapped; the visit also says `asked`) and `nudge_book` (4194304,
--   its Book tapped). `journey_steps()` and `journey_extra_mask()` know them.
-- * `visit_tool_marks()` gives them as kinds of the same names.
-- * `site_days.tools.<tool>.card` and `tool_counts()` count each tool's
--   visitors who saw the card, asked and tapped Book from it, and (while
--   visits are kept) went on to book after seeing it: `card { seen, asked,
--   book, booked }`.
-- * `insights_tool_visits(..., 'card')` opens the visits that saw it.
--
-- 20270108090000_tool_nudges.sql is applied on test, so it isn't edited.

create or replace function public.journey_steps()
returns table (step text, flag integer)
language sql
immutable
set search_path = ''
as $$
  values ('consultations', 1), ('consultation', 2), ('book', 4), ('time', 8), ('details', 16), ('contact', 32),
         ('pay', 64), ('paid', 128), ('failed', 256), ('whatsapp', 512), ('call', 1024), ('tool', 2048),
         ('code', 4096), ('code_ok', 8192), ('code_bad', 16384), ('plan', 32768), ('booked', 65536),
         ('tool_used', 131072), ('pdf', 262144), ('asked', 524288),
         ('nudged', 1048576), ('nudge_ask', 2097152), ('nudge_book', 4194304);
$$;

create or replace function public.journey_extra_mask(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key when 'whatsapp' then 512 when 'call' then 1024 when 'tool' then 2048 when 'plan' then 32768
                    when 'tool_used' then 131072 when 'pdf' then 262144 when 'asked' then 524288
                    when 'nudged' then 1048576 when 'nudge_ask' then 2097152 when 'nudge_book' then 4194304 end;
$$;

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
   where x.e ->> 1 in ('tool_used', 'pdf') and x.e ->> 2 in (select t.tool from public.free_tools() t where t.tool <> 'rashifal')
  union all
  select x.n, x.e ->> 2, 'asked', null::text
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) with ordinality as x(e, n)
   where x.e ->> 1 = 'asked' and x.e ->> 2 in (select t.tool from public.free_tools() t)
  union all
  select x.n, x.e ->> 2, x.e ->> 1, null::text
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) with ordinality as x(e, n)
   where x.e ->> 1 in ('nudged', 'nudge_ask', 'nudge_book') and x.e ->> 2 in (select t.tool from public.free_tools() t);
$$;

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
                   'pdf', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'pdf'),
                   'asked', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'asked'),
                   'card', jsonb_build_object(
                     'seen', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudged'),
                     'asked', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudge_ask'),
                     'book', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudge_book')))), '{}'::jsonb)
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
                           'asked', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'asked'),
                           'booked', (select count(distinct m.visitor) from marks m
                                       where m.tool = t.tool
                                         and exists (select 1 from booked b where b.visitor = m.visitor and b.started_at >= m.started_at)),
                           'card', jsonb_build_object(
                             'seen', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudged'),
                             'asked', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudge_ask'),
                             'book', (select count(distinct m.visitor) from marks m where m.tool = t.tool and m.kind = 'nudge_book'),
                             'booked', (select count(distinct m.visitor) from marks m
                                         where m.tool = t.tool and m.kind = 'nudged'
                                           and exists (select 1 from booked b where b.visitor = m.visitor and b.started_at >= m.started_at))))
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
                         'asked', (select coalesce(sum((d.tools -> t.tool ->> 'asked')::integer), 0) from days d),
                         'booked', null,
                         'card', jsonb_build_object(
                           'seen', (select coalesce(sum((d.tools -> t.tool -> 'card' ->> 'seen')::integer), 0) from days d),
                           'asked', (select coalesce(sum((d.tools -> t.tool -> 'card' ->> 'asked')::integer), 0) from days d),
                           'book', (select coalesce(sum((d.tools -> t.tool -> 'card' ->> 'book')::integer), 0) from days d),
                           'booked', null))
                       order by t.at)
                  from public.free_tools() t),
      'rashis', (select coalesce(jsonb_agg(jsonb_build_object('key', r.k, 'visitors', r.n) order by r.n desc, r.k), '[]'::jsonb)
                   from (select e.key as k, sum(e.value::integer) as n from days d, jsonb_each_text(d.rashis) e group by 1) r)
    )
  );
end;
$$;

revoke execute on function public.tool_counts(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_tool_visits(
  p_from timestamptz,
  p_to timestamptz,
  p_tool text,
  p_step text,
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
  size integer := least(greatest(coalesce(p_limit, 50), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.insights_check(p_from, p_to);
  if p_tool is null or p_tool not in (select t.tool from public.free_tools() t) then
    raise exception 'unknown tool' using errcode = '22023';
  end if;
  if p_step is null or p_step not in ('opened', 'used', 'pdf', 'asked', 'booked', 'card') then
    raise exception 'unknown step' using errcode = '22023';
  end if;

  return (
    with base as (
      select v.* from public.site_visits v where v.started_at >= p_from and v.started_at < p_to
    ),
    picked as (
      select b.* from base b
       where exists (select 1 from public.visit_tool_marks(b.events) m
                      where m.tool = p_tool
                        and (p_step in ('opened', 'booked')
                             or (p_step = 'used' and m.kind in ('used', 'pdf'))
                             or (p_step = 'pdf' and m.kind = 'pdf')
                             or (p_step = 'asked' and m.kind = 'asked')
                             or (p_step = 'card' and m.kind = 'nudged')))
         and (p_step <> 'booked'
              or exists (select 1 from base o where o.visitor = b.visitor and o.started_at >= b.started_at and (o.steps & 65664) <> 0))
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
end;
$$;

revoke execute on function public.insights_tool_visits(timestamptz, timestamptz, text, text, integer, integer) from public, anon;
grant execute on function public.insights_tool_visits(timestamptz, timestamptz, text, text, integer, integer) to authenticated;
