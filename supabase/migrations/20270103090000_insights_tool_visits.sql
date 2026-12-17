-- Insights Step 3.2, part 2: the Free tools card's steps open their visits,
-- and Journey → Other ways in says how many got a result or a PDF
-- (docs/dashboard/SKILL.md → Insights → Free tools).
--
-- * `journey_extra_mask()` knows `tool_used` and `pdf`, so
--   `insights_visit_rows()` opens those visits too.
-- * `insights_journey()` (as in 20261226090000_insights_journey.sql) adds
--   `side.toolUsed` and `side.toolPdf`.
-- * `insights_tool_visits()`: the visits behind one tool's step (opened, got
--   a result, PDF, or booked: that tool's visits by visitors who booked in the
--   period at or after it), the same rows as `insights_visit_rows()`.
--
-- 20270102090000_insights_tools_people.sql is on test, so it isn't edited.

create or replace function public.journey_extra_mask(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key when 'whatsapp' then 512 when 'call' then 1024 when 'tool' then 2048 when 'plan' then 32768
                    when 'tool_used' then 131072 when 'pdf' then 262144 end;
$$;

-- As before, with how many visits got a free tool's result (`toolUsed`) or its PDF (`toolPdf`).
create or replace function public.insights_journey(
  p_from timestamptz,
  p_to timestamptz,
  p_prev_from timestamptz,
  p_prev_to timestamptz,
  p_source text default null,
  p_device text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  exact boolean := p_from >= public.visits_kept_from();
  before_exact boolean := p_prev_from is not null and p_prev_from >= public.visits_kept_from();
  src text := nullif(lower(btrim(coalesce(p_source, ''))), '');
  dev text := nullif(btrim(coalesce(p_device, '')), '');
begin
  perform public.insights_check(p_from, p_to);
  if dev is not null and dev not in ('mobile', 'tablet', 'desktop') then
    raise exception 'bad device' using errcode = '22023';
  end if;

  if not exact then
    return (
      with days as (
        select d.* from public.site_days d
         where d.day >= (p_from at time zone 'Asia/Kolkata')::date and d.day <= public.ist_last_day(p_to)
      )
      select jsonb_build_object(
        'exact', false,
        'path', (select jsonb_agg(jsonb_build_object(
                          'step', j.step,
                          'visits', case when j.step = 'visits'
                                         then (select coalesce(sum(d.visitors), 0) from days d)
                                         else (select coalesce(sum((d.steps ->> j.step)::integer), 0) from days d) end)
                        order by j.at)
                   from public.journey_path() j),
        'before', null,
        'side', jsonb_build_object(
          'whatsapp', (select coalesce(sum((d.steps ->> 'whatsapp')::integer), 0) from days d),
          'call', (select coalesce(sum((d.steps ->> 'call')::integer), 0) from days d),
          'tool', (select coalesce(sum((d.steps ->> 'tool')::integer), 0) from days d),
          'toolBooked', null,
          'toolUsed', (select coalesce(sum((d.steps ->> 'tool_used')::integer), 0) from days d),
          'toolPdf', (select coalesce(sum((d.steps ->> 'pdf')::integer), 0) from days d),
          'plan', (select coalesce(sum((d.steps ->> 'plan')::integer), 0) from days d)
        ),
        'sources', '[]'::jsonb,
        'devices', null,
        'flow', '[]'::jsonb,
        'interested', (select count(*) from public.interested_people(p_from, p_to))
      )
    );
  end if;

  return (
    with base as (
      select v.source, v.device, v.steps from public.site_visits v where v.started_at >= p_from and v.started_at < p_to
    ),
    picked as (
      select * from base b where (src is null or b.source = src) and (dev is null or b.device = dev)
    ),
    prev as (
      select v.steps from public.site_visits v
       where before_exact and v.started_at >= p_prev_from and v.started_at < p_prev_to
         and (src is null or v.source = src) and (dev is null or v.device = dev)
    ),
    -- The Flow's sources: the six that brought the most visits, the rest as "other".
    tops as (
      select b.source, count(*) as n from base b where dev is null or b.device = dev
       group by b.source order by n desc, b.source limit 6
    )
    select jsonb_build_object(
      'exact', true,
      'path', (select jsonb_agg(jsonb_build_object(
                        'step', j.step,
                        'visits', (select count(*) from picked p where j.mask = 0 or (p.steps & j.mask) <> 0))
                      order by j.at)
                 from public.journey_path() j),
      'before', case when before_exact then
                  (select jsonb_agg(jsonb_build_object(
                            'step', j.step,
                            'visits', (select count(*) from prev p where j.mask = 0 or (p.steps & j.mask) <> 0))
                          order by j.at)
                     from public.journey_path() j)
                end,
      'side', jsonb_build_object(
        'whatsapp', (select count(*) from picked p where (p.steps & 512) <> 0),
        'call', (select count(*) from picked p where (p.steps & 1024) <> 0),
        'tool', (select count(*) from picked p where (p.steps & 2048) <> 0),
        'toolBooked', (select count(*) from picked p where (p.steps & 2048) <> 0 and (p.steps & 65664) <> 0),
        'toolUsed', (select count(*) from picked p where (p.steps & 131072) <> 0),
        'toolPdf', (select count(*) from picked p where (p.steps & 262144) <> 0),
        'plan', (select count(*) from picked p where (p.steps & 32768) <> 0)
      ),
      'sources', (select coalesce(jsonb_agg(jsonb_build_object('key', s.source, 'visits', s.n) order by s.n desc, s.source), '[]'::jsonb)
                    from (select b.source, count(*) as n from base b where dev is null or b.device = dev
                           group by b.source order by n desc, b.source limit 8) s),
      'devices', (select jsonb_build_object(
                           'mobile', count(*) filter (where b.device = 'mobile'),
                           'tablet', count(*) filter (where b.device = 'tablet'),
                           'desktop', count(*) filter (where b.device = 'desktop'))
                    from base b where src is null or b.source = src),
      'flow', (select coalesce(jsonb_agg(jsonb_build_object('source', f.source, 'outcome', f.outcome, 'visits', f.n) order by f.n desc, f.source, f.outcome), '[]'::jsonb)
                 from (select coalesce(t.source, 'other') as source, public.journey_outcome(p.steps) as outcome, count(*) as n
                         from picked p left join tops t on t.source = p.source
                        group by 1, 2) f),
      'interested', (select count(*) from public.interested_people(p_from, p_to))
    )
  );
end;
$$;

revoke execute on function public.insights_journey(timestamptz, timestamptz, timestamptz, timestamptz, text, text) from public, anon;
grant execute on function public.insights_journey(timestamptz, timestamptz, timestamptz, timestamptz, text, text) to authenticated;

-- The visits behind one free tool's step in a period (owners and the team),
-- newest first: `opened`, `used` (a result, or for Rashifal a sign read),
-- `pdf`, or `booked` (the tool's visits by visitors who booked in a visit
-- then or later in the period). Rows as insights_visit_rows().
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
  if p_step is null or p_step not in ('opened', 'used', 'pdf', 'booked') then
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
                             or (p_step = 'pdf' and m.kind = 'pdf')))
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
