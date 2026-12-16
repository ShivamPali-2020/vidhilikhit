-- Insights step 1.1: the link's tags (docs/dashboard/insights-tracking.md →
-- Where a visit came from; plan: docs/dashboard/utm-tracking-plan.md).
--
-- * A visit keeps all of its link's tags, not just the source and campaign:
--   the medium (`utm_medium`, or worked out from the source in the browser:
--   search, social, paid, email…), the content (`utm_content`: which exact
--   link, e.g. "bio" or "story") and the saved link (`utm_id`: a link made on
--   the dashboard's Marketing page, or an email campaign's).
-- * The daily summary counts campaigns and mediums too, so campaigns stay for
--   5 years (visits themselves go after 90 days).
-- * A booking's journey keeps the medium, content and link of its first visit
--   and of the visit it was made in, and every link seen before it (the last
--   one gets the booking on the Marketing page).
--
-- The tracking migration (20261220090000) is live, so it isn't edited.

-- ---------------------------------------------------------------------------
-- Visits
-- ---------------------------------------------------------------------------

alter table public.site_visits
  add column medium text check (medium ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  add column content text check (content ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  add column link text check (link ~ '^[a-z0-9][a-z0-9._-]{0,39}$');

comment on column public.site_visits.medium is 'What kind of link: utm_medium, or worked out from the source (search, social, paid, email, listing, print, ai, referral); null for direct.';
comment on column public.site_visits.content is 'Which exact link (utm_content), e.g. bio, story, visiting-card.';
comment on column public.site_visits.link is 'The saved link it came through (utm_id): a Marketing link or an email campaign''s. Kept even when it matches none.';

create index site_visits_link_idx on public.site_visits (link, started_at) where link is not null;

-- One beacon (as before), now with the link's medium, content and saved link.
-- They're kept from the visit's first beacon, like its source and campaign.
drop function public.record_visit_events(uuid, uuid, text, timestamptz, boolean, text, text, text, text, text, text, text, text, integer, integer, jsonb);

create function public.record_visit_events(
  p_visit uuid,
  p_visitor uuid,
  p_ref text,
  p_started timestamptz,
  p_new boolean,
  p_source text,
  p_campaign text,
  p_landing text,
  p_lang text,
  p_device text,
  p_city text,
  p_region text,
  p_country text,
  p_views integer,
  p_steps integer,
  p_events jsonb,
  p_medium text default null,
  p_content text default null,
  p_link text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  kept integer;
begin
  if p_started is null or p_started < now() - interval '1 day' or p_started > now() + interval '5 minutes' then
    return false;
  end if;
  insert into public.site_visits as v (id, visitor, ref, day, started_at, last_at, new_visitor, source, campaign, medium, content, link, landing, lang, device,
                                       city, region, country, views, steps, events)
  values (p_visit, p_visitor, p_ref, (p_started at time zone 'Asia/Kolkata')::date, p_started, greatest(now(), p_started), coalesce(p_new, false),
          coalesce(nullif(p_source, ''), 'direct'), nullif(p_campaign, ''), nullif(p_medium, ''), nullif(p_content, ''), nullif(p_link, ''),
          p_landing, coalesce(p_lang, 'en'), coalesce(p_device, 'desktop'),
          nullif(left(btrim(p_city), 60), ''), nullif(left(btrim(p_region), 60), ''), nullif(upper(btrim(p_country)), ''),
          greatest(coalesce(p_views, 0), 0), coalesce(p_steps, 0), public.first_events(coalesce(p_events, '[]'::jsonb), 80))
  on conflict (id) do update set
    last_at = greatest(v.last_at, excluded.last_at),
    views = v.views + excluded.views,
    steps = v.steps | excluded.steps,
    events = public.first_events(v.events || excluded.events, 80),
    city = coalesce(v.city, excluded.city),
    region = coalesce(v.region, excluded.region),
    country = coalesce(v.country, excluded.country)
  where v.visitor = excluded.visitor;
  get diagnostics kept = row_count;
  return kept > 0;
end;
$$;

revoke execute on function public.record_visit_events(uuid, uuid, text, timestamptz, boolean, text, text, text, text, text, text, text, text, integer, integer, jsonb, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Daily summaries
-- ---------------------------------------------------------------------------

alter table public.site_days
  add column campaigns jsonb not null default '{}'::jsonb,
  add column mediums jsonb not null default '{}'::jsonb;

comment on column public.site_days.campaigns is '{ campaign: visits } that day (top 20, the rest as "other"); visits without one aren''t counted.';
comment on column public.site_days.mediums is '{ medium: visits } that day (top 20); visits without one (direct) count as "none".';

-- A day's summary from its visits (as before), with its campaigns and mediums.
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
  insert into public.site_days as d (day, visitors, new_visitors, visits, views, steps, sources, campaigns, mediums, landings, pages, services, devices, langs, cities, rolled_at)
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
    rolled_at = excluded.rolled_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Journeys
-- ---------------------------------------------------------------------------

-- What a visitor did up to a booking or order made at `p_at` (as before), with
-- each visit's medium, content and link, and `links`: every link they came
-- through before it, the latest last.
create or replace function public.journey_of(p_visitor uuid, p_visit uuid, p_at timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with seen as (
    select v.* from public.site_visits v
     where v.visitor = p_visitor and v.started_at <= p_at + interval '1 day'
  ),
  first_visit as (
    select * from seen order by started_at limit 1
  ),
  made_in as (
    select * from seen order by (id = p_visit) desc, (started_at <= p_at) desc, started_at desc limit 1
  )
  select jsonb_build_object(
    'visits', (select count(*) from seen where started_at <= p_at),
    'firstAt', (select started_at from first_visit),
    'days', (select (p_at at time zone 'Asia/Kolkata')::date - day from first_visit),
    'first', (select jsonb_build_object('source', source, 'medium', medium, 'campaign', campaign, 'content', content, 'link', link, 'landing', landing) from first_visit),
    'visit', (select jsonb_build_object('id', id, 'at', started_at, 'ref', ref, 'source', source, 'medium', medium, 'campaign', campaign, 'content', content,
                                        'link', link, 'landing', landing, 'device', device, 'lang', lang, 'city', city, 'region', region, 'country', country,
                                        'views', views, 'steps', steps, 'events', events) from made_in),
    'steps', (select coalesce(bit_or(steps), 0) from seen),
    'sources', (select coalesce(jsonb_agg(distinct source), '[]'::jsonb) from seen where started_at <= p_at),
    'links', (select coalesce(jsonb_agg(l.link order by l.at), '[]'::jsonb)
                from (select link, max(started_at) as at from seen where link is not null and started_at <= p_at group by link) l)
  );
$$;
