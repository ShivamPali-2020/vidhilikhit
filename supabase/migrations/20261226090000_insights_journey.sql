-- Insights Step 2, part 4: the Journey tab (docs/dashboard/SKILL.md → Insights → Journey).
--
-- * `journey_path()`: the path's steps in order, each with the journey_steps()
--   bits that count as reaching it or going further (equal to `PATH_STEPS` in
--   src/lib/insights/journey-path.ts; a test checks).
-- * `journey_outcome()`: how far a visit got, for the Flow (looked around,
--   opened a booking page, chatted or called, booked).
-- * `insights_journey()`: the path for a period (and the period before), chats,
--   calls, free tools and plans, the sources and devices to filter by, the Flow
--   from sources into outcomes, and how many signed-in clients were interested
--   but didn't book. Exact per visit while visits are kept (90 days); older
--   periods from the daily totals (visitors each day, no filters, no Flow).
-- * `insights_visit_rows()`: the visits behind a step, an outcome, a source or
--   a device (tapping the path or the Flow).
--
-- 20261225090000_insights_command_centre.sql is on test, so it isn't edited.

-- ---------------------------------------------------------------------------
-- The path
-- ---------------------------------------------------------------------------

-- Each step counts the visits that reached it or any later step, so the path
-- only ever narrows. `mask` 0: every visit.
create or replace function public.journey_path()
returns table (at integer, step text, mask integer)
language sql
immutable
set search_path = ''
as $$
  values (1, 'visits', 0),
         -- consultations | consultation | book | time | details | contact | pay | paid | failed | booked
         (2, 'looked', 66047),
         (3, 'consultation', 66046),
         (4, 'book', 66044),
         (5, 'time', 66040),
         -- details | contact and on
         (6, 'details', 66032),
         -- pay | paid | failed | booked
         (7, 'pay', 65984),
         -- paid | booked
         (8, 'booked', 65664);
$$;

-- The other things a visit can do, by themselves: WhatsApp, call, a free tool, a plan's payment.
create or replace function public.journey_extra_mask(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key when 'whatsapp' then 512 when 'call' then 1024 when 'tool' then 2048 when 'plan' then 32768 end;
$$;

-- How far a visit got, for the Flow: booked (paid or sent), else chatted or
-- called, else opened a booking page, else looked around.
create or replace function public.journey_outcome(p_steps integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when (p_steps & 65664) <> 0 then 'booked'
           when (p_steps & 1536) <> 0 then 'chat'
           when (p_steps & 66044) <> 0 then 'book'
           else 'looked'
         end;
$$;

-- ---------------------------------------------------------------------------
-- The Journey tab
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- The visits behind the path and the Flow
-- ---------------------------------------------------------------------------

-- The period's visits (while they're kept), newest first, narrowed by a path
-- step (reached it or further) or another step (whatsapp, call, tool, plan),
-- an outcome, a source and a device. The same rows as insights_rows('visits').
-- A source of "other" means the sources outside the period's top six (the Flow's).
create or replace function public.insights_visit_rows(
  p_from timestamptz,
  p_to timestamptz,
  p_step text default null,
  p_outcome text default null,
  p_source text default null,
  p_device text default null,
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
  mask integer;
  src text := nullif(lower(btrim(coalesce(p_source, ''))), '');
  dev text := nullif(btrim(coalesce(p_device, '')), '');
begin
  perform public.insights_check(p_from, p_to);
  if p_step is not null then
    mask := coalesce((select j.mask from public.journey_path() j where j.step = p_step), public.journey_extra_mask(p_step));
    if mask is null then
      raise exception 'unknown step' using errcode = '22023';
    end if;
  end if;
  if p_outcome is not null and p_outcome not in ('looked', 'book', 'chat', 'booked') then
    raise exception 'unknown outcome' using errcode = '22023';
  end if;
  if dev is not null and dev not in ('mobile', 'tablet', 'desktop') then
    raise exception 'bad device' using errcode = '22023';
  end if;

  return (
    with base as (
      select v.* from public.site_visits v where v.started_at >= p_from and v.started_at < p_to
    ),
    tops as (
      select b.source from base b where dev is null or b.device = dev
       group by b.source order by count(*) desc, b.source limit 6
    ),
    picked as (
      select b.* from base b
       where (mask is null or mask = 0 or (b.steps & mask) <> 0)
         and (p_outcome is null or public.journey_outcome(b.steps) = p_outcome)
         and (dev is null or b.device = dev)
         and (src is null
              or (src = 'other' and b.source not in (select t.source from tops t))
              or b.source = src)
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

revoke execute on function public.insights_visit_rows(timestamptz, timestamptz, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.insights_visit_rows(timestamptz, timestamptz, text, text, text, text, integer, integer) to authenticated;
