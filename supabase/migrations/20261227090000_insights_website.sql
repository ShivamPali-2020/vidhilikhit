-- Insights Step 2, part 5: the Website tab (docs/dashboard/SKILL.md → Insights → Website).
--
-- * `booking_origins()`: where each booking of a period came from: the
--   channel (`utm_medium`, or worked out from the source), source, campaign
--   and content of the visit it was made in (the visit itself while it's
--   kept, else the journey copied onto the booking, else `bookings.source`),
--   and the money it brought in (the ledger, refunds taken off). Bookings
--   with none of these (added by the team, WhatsApp without a code) aren't
--   from the website.
-- * `insights_sources()`: the tab's numbers. Every channel → source →
--   campaign → content with its visits, chats, bookings and money (visits per
--   visit while they're kept; older periods have each channel's visits from
--   the daily totals and bookings for the rest), campaigns with the first and
--   last day they were seen, visitors over time with the period before,
--   pages, devices, languages, cities and signed-in clients.
-- * `insights_origin_rows()`: the visits or the bookings behind a row.
--
-- In all three, '' means "none" (no channel: direct; no campaign; no content).
-- 20261226090000_insights_journey.sql is on test, so it isn't edited.

-- ---------------------------------------------------------------------------
-- Where a booking came from
-- ---------------------------------------------------------------------------

-- The bookings made in a period that went through (not the team's tests), each
-- with its origin. `found` false: not from the website. `paise`: everything
-- the ledger holds for it (refunds taken off), whoever asks (callers hide it
-- from the team).
create or replace function public.booking_origins(p_from timestamptz, p_to timestamptz)
returns table (booking_id uuid, medium text, source text, campaign text, content text, found boolean, paise bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with picked as (
    select b.id, b.source as booking_source, v.id as visit_id,
           v.medium as v_medium, v.source as v_source, v.campaign as v_campaign, v.content as v_content,
           case when jsonb_typeof(j.journey -> 'visit') = 'object' then j.journey -> 'visit' end as journey_visit
      from public.bookings b
      left join public.site_visits v on v.id = b.visit_id
      left join public.journeys j on j.booking_id = b.id
     where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
       and not public.is_team_email(b.contact_email)
  ),
  money as (
    select l.booking_id, sum(l.paise)::bigint as paise
      from public.money_ledger l
     where l.booking_id in (select p.id from picked p)
     group by l.booking_id
  )
  select p.id,
         case when p.visit_id is not null then coalesce(p.v_medium, '')
              when p.journey_visit is not null then coalesce(p.journey_visit ->> 'medium', '')
              when p.booking_source is null or p.booking_source = 'direct' then ''
              else 'unknown' end,
         case when p.visit_id is not null then p.v_source
              when p.journey_visit is not null then coalesce(p.journey_visit ->> 'source', 'direct')
              else coalesce(p.booking_source, 'direct') end,
         case when p.visit_id is not null then coalesce(p.v_campaign, '')
              when p.journey_visit is not null then coalesce(p.journey_visit ->> 'campaign', '')
              else '' end,
         case when p.visit_id is not null then coalesce(p.v_content, '')
              when p.journey_visit is not null then coalesce(p.journey_visit ->> 'content', '')
              else '' end,
         p.visit_id is not null or p.journey_visit is not null or p.booking_source is not null,
         coalesce(m.paise, 0)
    from picked p
    left join money m on m.booking_id = p.id;
$$;

revoke execute on function public.booking_origins(timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The Website tab
-- ---------------------------------------------------------------------------

create or replace function public.insights_sources(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  exact boolean := p_from >= public.visits_kept_from();
  d_from date := (p_from at time zone 'Asia/Kolkata')::date;
  d_last date := public.ist_last_day(p_to);
  b_from date := (p_prev_from at time zone 'Asia/Kolkata')::date;
  b_last date := public.ist_last_day(p_prev_to);
  unit text := case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end;
begin
  perform public.insights_check(p_from, p_to);

  return (
    with bk as (
      select * from public.booking_origins(p_from, p_to)
    ),
    visits as (
      select v.* from public.site_visits v where exact and v.started_at >= p_from and v.started_at < p_to
    ),
    seen as (
      select coalesce(v.medium, '') as medium, v.source, coalesce(v.campaign, '') as campaign, coalesce(v.content, '') as content,
             count(*) as visits, count(*) filter (where (v.steps & 1536) <> 0) as chats
        from visits v
       group by 1, 2, 3, 4
    ),
    won as (
      select b.medium, b.source, b.campaign, b.content, count(*) as bookings, sum(b.paise)::bigint as paise
        from bk b where b.found
       group by 1, 2, 3, 4
    ),
    origins as (
      select coalesce(s.medium, w.medium) as medium, coalesce(s.source, w.source) as source,
             coalesce(s.campaign, w.campaign) as campaign, coalesce(s.content, w.content) as content,
             case when exact then coalesce(s.visits, 0) end as visits, coalesce(s.chats, 0) as chats,
             coalesce(w.bookings, 0) as bookings, coalesce(w.paise, 0) as paise
        from seen s
        full join won w on w.medium = s.medium and w.source = s.source and w.campaign = s.campaign and w.content = s.content
    ),
    days as (
      select d.* from public.site_days d where d.day >= d_from and d.day <= d_last
    ),
    -- Campaigns: visits from the daily totals (any period), bookings from the bookings' origins.
    camp_seen as (
      select e.key as campaign, sum(e.value::integer) as visits
        from days d, jsonb_each_text(d.campaigns) e
       where e.key <> 'other'
       group by e.key
    ),
    camp_won as (
      select b.campaign, count(*) as bookings, sum(b.paise)::bigint as paise
        from bk b where b.found and b.campaign <> ''
       group by b.campaign
    ),
    camps as (
      select coalesce(c.campaign, w.campaign) as campaign, coalesce(c.visits, 0) as visits,
             coalesce(w.bookings, 0) as bookings, coalesce(w.paise, 0) as paise
        from camp_seen c
        full join camp_won w on w.campaign = c.campaign
       order by coalesce(w.bookings, 0) desc, coalesce(c.visits, 0) desc, 1
       limit 12
    )
    select jsonb_build_object(
      'owner', owner,
      'exact', exact,
      'totals', jsonb_build_object(
        'visits', case when exact then (select count(*) from visits) else (select coalesce(sum(d.visits), 0) from days d) end,
        'chats', case when exact then (select count(*) from visits v where (v.steps & 1536) <> 0) end,
        'bookings', (select count(*) from bk b where b.found),
        'paise', case when owner then (select coalesce(sum(b.paise), 0) from bk b where b.found) end,
        'offSite', (select count(*) from bk b where not b.found),
        'offSitePaise', case when owner then (select coalesce(sum(b.paise), 0) from bk b where not b.found) end
      ),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object(
                        'medium', o.medium, 'source', o.source, 'campaign', o.campaign, 'content', o.content,
                        'visits', o.visits, 'chats', o.chats, 'bookings', o.bookings,
                        'paise', case when owner then o.paise end)
                      order by o.visits desc nulls last, o.bookings desc, o.medium, o.source, o.campaign, o.content), '[]'::jsonb)
                 from (select * from origins order by visits desc nulls last, bookings desc, medium, source, campaign, content limit 300) o),
      -- Older periods: each channel's visits from the daily totals ("none": direct).
      'mediums', case when not exact then (select public.sum_counts(d.mediums) from days d) end,
      'campaigns', (select coalesce(jsonb_agg(jsonb_build_object(
                            'campaign', c.campaign,
                            'source', coalesce(
                              (select v.source from public.site_visits v where v.campaign = c.campaign group by v.source order by count(*) desc, v.source limit 1),
                              (select b.source from bk b where b.campaign = c.campaign group by b.source order by count(*) desc, b.source limit 1)),
                            'medium', coalesce(
                              (select v.medium from public.site_visits v where v.campaign = c.campaign and v.medium is not null group by v.medium order by count(*) desc, v.medium limit 1),
                              (select nullif(b.medium, '') from bk b where b.campaign = c.campaign group by b.medium order by count(*) desc, b.medium limit 1)),
                            'visits', c.visits,
                            'bookings', c.bookings,
                            'paise', case when owner then c.paise end,
                            'firstDay', (select min(d.day) from public.site_days d where d.campaigns ? c.campaign),
                            'lastDay', (select max(d.day) from public.site_days d where d.campaigns ? c.campaign))
                          order by c.bookings desc, c.visits desc, c.campaign), '[]'::jsonb)
                      from camps c),
      'series', (select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket, 'visitors', s.visitors) order by s.bucket), '[]'::jsonb)
                   from (select date_trunc(unit, d.day::timestamp)::date as bucket, sum(d.visitors)::integer as visitors
                           from days d group by 1) s),
      'seriesBefore', (select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket, 'visitors', s.visitors) order by s.bucket), '[]'::jsonb)
                         from (select date_trunc(unit, d.day::timestamp)::date as bucket, sum(d.visitors)::integer as visitors
                                 from public.site_days d where d.day >= b_from and d.day <= b_last group by 1) s),
      'pages', (select public.top_counts(coalesce(public.sum_counts(d.pages), '{}'::jsonb), 10) from days d),
      'devices', (select coalesce(public.sum_counts(d.devices), '{}'::jsonb) from days d),
      'langs', (select coalesce(public.sum_counts(d.langs), '{}'::jsonb) from days d),
      'cities', (select public.top_counts(coalesce(public.sum_counts(d.cities), '{}'::jsonb), 8) from days d),
      'signedIn', case when exact then (select count(distinct vp.person) from public.visit_people vp join visits v on v.id = vp.visit) end,
      'since', (select min(d.day) from public.site_days d)
    )
  );
end;
$$;

revoke execute on function public.insights_sources(timestamptz, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.insights_sources(timestamptz, timestamptz, timestamptz, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- The visits or bookings behind a row
-- ---------------------------------------------------------------------------

-- `p_list` 'visits' (the period's visits, while they're kept; the rows of
-- insights_rows('visits')) or 'bookings' (those from the website; the rows of
-- insights_rows('bookings')), newest first, narrowed to a channel, source,
-- campaign and content (null: any; '': none).
create or replace function public.insights_origin_rows(
  p_list text,
  p_from timestamptz,
  p_to timestamptz,
  p_medium text default null,
  p_source text default null,
  p_campaign text default null,
  p_content text default null,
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
  size integer := least(greatest(coalesce(p_limit, 50), 1), 2000);
  skip integer := greatest(coalesce(p_offset, 0), 0);
begin
  perform public.insights_check(p_from, p_to);

  if p_list = 'visits' then
    return (
      with picked as (
        select v.* from public.site_visits v
         where v.started_at >= p_from and v.started_at < p_to
           and (p_medium is null or coalesce(v.medium, '') = p_medium)
           and (p_source is null or v.source = p_source)
           and (p_campaign is null or coalesce(v.campaign, '') = p_campaign)
           and (p_content is null or coalesce(v.content, '') = p_content)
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

  if p_list = 'bookings' then
    return (
      with picked as (
        select b.*, o.paise as brought
          from public.booking_origins(p_from, p_to) o
          join public.bookings b on b.id = o.booking_id
         where o.found
           and (p_medium is null or o.medium = p_medium)
           and (p_source is null or o.source = p_source)
           and (p_campaign is null or o.campaign = p_campaign)
           and (p_content is null or o.content = p_content)
      ),
      page as (
        select * from picked order by created_at desc, id limit size offset skip
      )
      select jsonb_build_object(
        'total', (select count(*) from picked),
        'paise', case when owner then (select coalesce(sum(brought), 0) from picked) end,
        'rows', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'id', p.id, 'reference', p.reference, 'createdAt', p.created_at, 'startsAt', p.starts_at,
                   'name', p.contact_name, 'email', p.contact_email, 'service', p.service_slug, 'status', p.status,
                   'how', public.booking_how(p.paid_by, p.made_by), 'source', p.source,
                   'confirmBy', p.confirm_by, 'expiresAt', p.hold_expires_at,
                   'paise', case when owner then p.amount_paise end
                 ) order by p.created_at desc, p.id)
            from page p
        ), '[]'::jsonb)
      )
    );
  end if;

  raise exception 'unknown list' using errcode = '22023';
end;
$$;

revoke execute on function public.insights_origin_rows(text, timestamptz, timestamptz, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.insights_origin_rows(text, timestamptz, timestamptz, text, text, text, text, integer, integer) to authenticated;
