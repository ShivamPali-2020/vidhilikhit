-- Insights v2, step 1: tracking (docs/dashboard/SKILL.md → Insights → Tracking).
-- Data starts building up now; the new dashboard reads it in step 2.
--
-- * Visits replace the daily-hash visitor counter. The browser makes an
--   anonymous random visitor ID (no name, no IP address; forgotten after 13
--   months away) and a visit ID (a new one after 30 quiet minutes), and sends
--   each page's journey steps in one beacon to `/e` on the website's own
--   domain. A small Cloudflare Worker adds the city, drops robots and passes
--   it on without the address. One row per visit is kept 90 days
--   (`site_visits`), one summary row per day 5 years (`site_days`), and a
--   booking's or plan order's journey is copied for good (`journeys`).
-- * WhatsApp ref: the website's WhatsApp messages end with "Ref VL-7K2Q" (from
--   the visitor ID), so a booking the team makes from that chat can be linked
--   to the visits (`visit_by_ref()`, `website_ref()`).
-- * Money ledger (`money_ledger`): every rupee in or out on the India day it
--   moved: online charges, direct payments, plans and credit packs, refunds
--   (gateway refunds on the day made, by hand on the day sent). Every money
--   number reads it; owners open the rows behind a number (`insights_ledger()`).
-- * Payment recovery: "Booked again" only when they booked the same
--   consultation (or bought the same plan); something else is its own outcome
--   (`other`). The team's reminders (an email, a WhatsApp chat opened) are
--   kept with when and who (`payment_reminders`).
--
-- The current Insights page keeps working: its website, overview and money
-- functions are rewired to the new tables with the same shapes.

-- ---------------------------------------------------------------------------
-- The daily-hash visitor counter goes
-- ---------------------------------------------------------------------------

drop function if exists public.record_visit(date, text, boolean, smallint, text, text, text, text);
drop function if exists public.visitor_salt();
drop table if exists public.site_visitors;
drop table if exists public.visitor_salts;
drop table if exists public.site_months;
drop table if exists public.site_days;

-- ---------------------------------------------------------------------------
-- Visits
-- ---------------------------------------------------------------------------

-- The journey's steps as bits (src/lib/insights/journey.ts → JOURNEY_STEPS, kept the same; a test checks).
create or replace function public.journey_steps()
returns table (step text, flag integer)
language sql
immutable
set search_path = ''
as $$
  values ('consultations', 1), ('consultation', 2), ('book', 4), ('time', 8), ('details', 16), ('contact', 32),
         ('pay', 64), ('paid', 128), ('failed', 256), ('whatsapp', 512), ('call', 1024), ('tool', 2048),
         ('code', 4096), ('code_ok', 8192), ('code_bad', 16384), ('plan', 32768), ('booked', 65536);
$$;

create table public.site_visits (
  -- Both made by the browser: the visit, and the visitor (an anonymous random ID kept on their device).
  id uuid primary key,
  visitor uuid not null,
  -- The visitor's WhatsApp ref ("VL-7K2Q", from the visitor ID).
  ref text not null check (ref ~ '^VL-[0-9A-HJKMNP-TV-Z]{4}$'),
  -- The India day the visit started.
  day date not null,
  started_at timestamptz not null,
  last_at timestamptz not null,
  -- The visitor ID was made in this visit (a first visit on this device).
  new_visitor boolean not null default false,
  source text not null default 'direct' check (source ~ '^[a-z0-9][a-z0-9._-]{0,39}$'),
  campaign text check (campaign ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  landing text not null check (landing ~ '^/(en|hi|mr)/' and char_length(landing) <= 100),
  lang text not null default 'en' check (lang in ('en', 'hi', 'mr')),
  device text not null default 'desktop' check (device in ('mobile', 'tablet', 'desktop')),
  -- From Cloudflare, for the moment of the visit (the address itself never arrives).
  city text check (char_length(city) <= 60),
  region text check (char_length(region) <= 60),
  country text check (country ~ '^[A-Z]{2}$'),
  views integer not null default 0 check (views >= 0),
  -- Steps reached (journey_steps() bits).
  steps integer not null default 0,
  -- [[seconds since the start, step or "view", detail], …]: the first 80.
  events jsonb not null default '[]'::jsonb check (jsonb_typeof(events) = 'array'),
  check (last_at >= started_at)
);

comment on table public.site_visits is
  'One row per website visit (anonymous visitor ID, no IP address): where it came from, the journey steps. Backend writes; kept 90 days, then only site_days. Read through the Insights functions.';

create index site_visits_day_idx on public.site_visits (day, last_at);
create index site_visits_visitor_idx on public.site_visits (visitor, started_at);
create index site_visits_ref_idx on public.site_visits (ref, last_at desc);

alter table public.site_visits enable row level security;
revoke all on table public.site_visits from anon, authenticated;

-- One row per India day, worked out from its visits by the sweep (today's every few minutes).
create table public.site_days (
  day date primary key,
  -- Different visitors that day, of them new to the site, visits and page views.
  visitors integer not null default 0,
  new_visitors integer not null default 0,
  visits integer not null default 0,
  views integer not null default 0,
  -- { step: visitors who reached it that day } (journey_steps(), plus `looked`: any consultation page).
  steps jsonb not null default '{}'::jsonb,
  -- { key: visits } (top 20 each, the rest as "other"); pages: { path: views }; services: { slug: visits that looked at it }.
  sources jsonb not null default '{}'::jsonb,
  landings jsonb not null default '{}'::jsonb,
  pages jsonb not null default '{}'::jsonb,
  services jsonb not null default '{}'::jsonb,
  devices jsonb not null default '{}'::jsonb,
  langs jsonb not null default '{}'::jsonb,
  cities jsonb not null default '{}'::jsonb,
  -- Late beacons can still change a day until the day after next.
  closed boolean not null default false,
  rolled_at timestamptz not null default now()
);

comment on table public.site_days is 'One summary row per India day of website visits (no visitor IDs). Kept 5 years.';

alter table public.site_days enable row level security;
revoke all on table public.site_days from anon, authenticated;

-- A booking or plan order made on the website remembers the visit it came from;
-- its journey (`journey_of()`) is copied here a day later and kept with it.
alter table public.bookings
  add column visitor_id uuid,
  add column visit_id uuid;

alter table public.plan_orders
  add column visitor_id uuid,
  add column visit_id uuid;

comment on column public.bookings.visitor_id is
  'The website visitor (anonymous ID) it came from: sent with a website booking, or found by the WhatsApp ref the team pasted. Backend only.';

create table public.journeys (
  booking_id uuid unique references public.bookings (id) on delete cascade,
  plan_order_id uuid unique references public.plan_orders (id) on delete cascade,
  journey jsonb not null,
  copied_at timestamptz not null default now(),
  check ((booking_id is null) <> (plan_order_id is null))
);

comment on table public.journeys is 'How a booking or plan order came about on the website (journey_of()), copied a day after it was made; kept with it.';

alter table public.journeys enable row level security;
revoke all on table public.journeys from anon, authenticated;

-- The first `p_max` items of a JSON list.
create or replace function public.first_events(p_events jsonb, p_max integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_events) is distinct from 'array' then '[]'::jsonb
    when jsonb_array_length(p_events) <= p_max then p_events
    else (select jsonb_agg(x.e order by x.n) from jsonb_array_elements(p_events) with ordinality x(e, n) where x.n <= p_max)
  end;
$$;

-- One beacon: the visit (made by its first beacon) and its new steps. Another
-- visitor's visit ID is ignored, and so is a visit that started over a day ago.
-- True when kept.
create or replace function public.record_visit_events(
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
  p_events jsonb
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
  insert into public.site_visits as v (id, visitor, ref, day, started_at, last_at, new_visitor, source, campaign, landing, lang, device,
                                       city, region, country, views, steps, events)
  values (p_visit, p_visitor, p_ref, (p_started at time zone 'Asia/Kolkata')::date, p_started, greatest(now(), p_started), coalesce(p_new, false),
          coalesce(nullif(p_source, ''), 'direct'), nullif(p_campaign, ''), p_landing, coalesce(p_lang, 'en'), coalesce(p_device, 'desktop'),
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

-- A day's summary from its visits (made again while the day can still change).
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
  insert into public.site_days as d (day, visitors, new_visitors, visits, views, steps, sources, landings, pages, services, devices, langs, cities, rolled_at)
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
    landings = excluded.landings,
    pages = excluded.pages,
    services = excluded.services,
    devices = excluded.devices,
    langs = excluded.langs,
    cities = excluded.cities,
    rolled_at = excluded.rolled_at;
end;
$$;

-- What a visitor did up to a booking or order made at `p_at` (and the day
-- after, for paying): how many visits, where the first came from, and the
-- visit it was made in with its steps.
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
    'first', (select jsonb_build_object('source', source, 'campaign', campaign, 'landing', landing) from first_visit),
    'visit', (select jsonb_build_object('id', id, 'at', started_at, 'ref', ref, 'source', source, 'campaign', campaign, 'landing', landing,
                                        'device', device, 'lang', lang, 'city', city, 'region', region, 'country', country,
                                        'views', views, 'steps', steps, 'events', events) from made_in),
    'steps', (select coalesce(bit_or(steps), 0) from seen),
    'sources', (select coalesce(jsonb_agg(distinct source), '[]'::jsonb) from seen where started_at <= p_at)
  );
$$;

-- Journeys of bookings and plan orders made a day ago or more (once each).
create or replace function public.copy_journeys()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
  m integer;
begin
  insert into public.journeys (booking_id, journey)
  select b.id, public.journey_of(b.visitor_id, b.visit_id, b.created_at)
    from public.bookings b
   where b.visitor_id is not null
     and b.created_at < now() - interval '1 day'
     and b.created_at > now() - interval '89 days'
     and not exists (select 1 from public.journeys j where j.booking_id = b.id)
  on conflict do nothing;
  get diagnostics n = row_count;
  insert into public.journeys (plan_order_id, journey)
  select o.id, public.journey_of(o.visitor_id, o.visit_id, o.created_at)
    from public.plan_orders o
   where o.visitor_id is not null
     and o.created_at < now() - interval '1 day'
     and o.created_at > now() - interval '89 days'
     and not exists (select 1 from public.journeys j where j.plan_order_id = o.id)
  on conflict do nothing;
  get diagnostics m = row_count;
  return n + m;
end;
$$;

-- The latest visit with this WhatsApp ref (one that tapped WhatsApp first), for linking a booking.
create or replace function public.visit_by_ref(p_ref text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'visit', v.id,
           'visitor', v.visitor,
           'ref', v.ref,
           'at', v.last_at,
           'source', v.source,
           'campaign', v.campaign,
           'landing', v.landing,
           'device', v.device,
           'city', v.city,
           'whatsapp', (v.steps & 512) <> 0,
           'visits', (select count(*) from public.site_visits w where w.visitor = v.visitor),
           'firstAt', (select min(w.started_at) from public.site_visits w where w.visitor = v.visitor)
         )
    from public.site_visits v
   where v.ref = upper(btrim(p_ref))
   order by ((v.steps & 512) <> 0) desc, v.last_at desc
   limit 1;
$$;

-- The same for the dashboard's New booking (owners and the team): null when not found.
create or replace function public.website_ref(p_ref text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_ref is null or upper(btrim(p_ref)) !~ '^VL-[0-9A-HJKMNP-TV-Z]{4}$' then
    return null;
  end if;
  return public.visit_by_ref(p_ref);
end;
$$;

revoke execute on function public.record_visit_events(uuid, uuid, text, timestamptz, boolean, text, text, text, text, text, text, text, text, integer, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.roll_site_day(date) from public, anon, authenticated;
revoke execute on function public.journey_of(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.copy_journeys() from public, anon, authenticated;
revoke execute on function public.visit_by_ref(text) from public, anon, authenticated;
revoke execute on function public.website_ref(text) from public, anon;
grant execute on function public.website_ref(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Money ledger
-- ---------------------------------------------------------------------------

-- Every movement of money, on the India day it happened (the date money came
-- in or went back, as the bank and the gateway show it). `paise` is negative
-- for refunds. `staff`: the client's email is on the team (a test, most likely).
-- Owners only, through the Insights functions (never readable directly).
create or replace view public.money_ledger as
  -- Online booking payments, on the day charged.
  select 'booking'::text as kind, 'online'::text as way,
         (p.captured_at at time zone 'Asia/Kolkata')::date as day, p.captured_at as at, p.amount_paise::bigint as paise,
         b.id as booking_id, null::uuid as subscription_id, p.id as payment_id, null::uuid as refund_id,
         b.service_slug, null::text as plan_name, p.provider as gateway, p.method,
         b.offer_label, b.offer_discount_paise, b.gateway_discount_paise, b.list_price_paise,
         b.contact_email as email, b.contact_name as name, null::text as reason
    from public.payments p
    join public.bookings b on b.id = p.booking_id
   where p.status in ('captured', 'refunded') and p.captured_at is not null
  union all
  -- Bookings paid directly, on the day recorded.
  select 'booking', 'direct', (b.created_at at time zone 'Asia/Kolkata')::date, b.created_at, b.amount_paise::bigint,
         b.id, null, null, null, b.service_slug, null, null, b.paid_via,
         b.offer_label, b.offer_discount_paise, b.gateway_discount_paise, b.list_price_paise,
         b.contact_email, b.contact_name, null
    from public.bookings b
   where b.paid_by = 'outside' and b.amount_paise > 0 and b.status not in ('held', 'expired')
  union all
  -- Plans and credit packs paid online or directly, on the day bought.
  select case when s.kind = 'credits' then 'credits' else 'plan' end,
         case when s.paid_by = 'online' then 'online' else 'direct' end,
         (s.created_at at time zone 'Asia/Kolkata')::date, s.created_at, s.amount_paise::bigint,
         null, s.id, null, null, null, coalesce(s.snapshot -> 'name' ->> 'en', s.snapshot ->> 'name'),
         o.provider, s.paid_via,
         null, 0, 0, null,
         s.email, s.contact_name, null
    from public.client_subscriptions s
    left join lateral (select x.provider from public.plan_orders x where x.subscription_id = s.id order by x.created_at desc limit 1) o on true
   where s.paid_by in ('online', 'outside') and s.amount_paise > 0
  union all
  -- Refunds: at the gateway on the day made, by hand on the day sent.
  select 'refund', case when r.by_hand then 'by_hand' else 'gateway' end,
         coalesce(r.refunded_on, (r.created_at at time zone 'Asia/Kolkata')::date),
         case when r.refunded_on is null or r.refunded_on = (r.created_at at time zone 'Asia/Kolkata')::date then r.created_at
              else r.refunded_on::timestamp at time zone 'Asia/Kolkata' end,
         -r.amount_paise::bigint,
         r.booking_id, r.subscription_id, r.payment_id, r.id,
         b.service_slug, coalesce(s.snapshot -> 'name' ->> 'en', s.snapshot ->> 'name'),
         coalesce(p.provider, case when r.via = 'gateway' then (select x.provider from public.payments x where x.booking_id = r.booking_id order by x.created_at desc limit 1) end),
         r.via,
         null, 0, 0, null,
         coalesce(b.contact_email, s.email), coalesce(b.contact_name, s.contact_name), r.reason
    from public.refunds r
    left join public.bookings b on b.id = r.booking_id
    left join public.client_subscriptions s on s.id = r.subscription_id
    left join public.payments p on p.id = r.payment_id
   where r.status in ('pending', 'processed');

comment on view public.money_ledger is
  'Every rupee in (online charges, direct payments, plans, credit packs) and out (refunds), on the India day it moved. Owners only, through the Insights functions.';

revoke all on table public.money_ledger from public, anon, authenticated;

-- One page of the ledger's rows in a period (owners): what a money number is made of.
-- `p_kind`: all, in (money in), booking, plan, credits or refund.
create or replace function public.insights_ledger(p_from timestamptz, p_to timestamptz, p_kind text default 'all', p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  if not public.is_owner() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  return (
    with picked as (
      select l.* from public.money_ledger l
       where l.at >= p_from and l.at < p_to
         and (coalesce(p_kind, 'all') = 'all' or (p_kind = 'in' and l.kind <> 'refund') or l.kind = p_kind)
    ),
    page as (
      select * from picked order by at desc, coalesce(booking_id, subscription_id)
       limit least(greatest(coalesce(p_limit, 50), 1), 200)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', (select count(*) from picked),
      'paise', (select coalesce(sum(paise), 0) from picked),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'kind', kind, 'way', way, 'day', day, 'at', at, 'paise', paise,
                 'bookingId', booking_id, 'subscriptionId', subscription_id, 'refundId', refund_id,
                 'service', service_slug, 'plan', plan_name, 'gateway', gateway, 'method', method,
                 'offer', offer_label, 'offerPaise', offer_discount_paise, 'gatewayOfferPaise', gateway_discount_paise,
                 'email', email, 'name', name, 'reason', reason,
                 'staff', exists (select 1 from public.admin_emails a where a.email = lower(page.email))
               ) order by at desc)
          from page
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.insights_ledger(timestamptz, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.insights_ledger(timestamptz, timestamptz, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- The current Insights page on the new tables (same shapes)
-- ---------------------------------------------------------------------------

-- Money that came in during a period, less refunds given in it (owners): the ledger's sum.
create or replace function public.insights_money_total(p_from timestamptz, p_to timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(l.paise), 0)::bigint from public.money_ledger l where l.at >= p_from and l.at < p_to;
$$;

create or replace function public.insights_money_parts(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with picked as (
    select l.* from public.money_ledger l where l.at >= p_from and l.at < p_to
  ),
  made as (
    select b.offer_discount_paise, b.gateway_discount_paise from public.bookings b
     where b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
  )
  select jsonb_build_object(
    'online', (select coalesce(sum(paise), 0) from picked where kind = 'booking' and way = 'online'),
    'direct', (select coalesce(sum(paise), 0) from picked where kind = 'booking' and way = 'direct'),
    'plans', (select coalesce(sum(paise), 0) from picked where kind in ('plan', 'credits')),
    'refunds', (select coalesce(-sum(paise), 0) from picked where kind = 'refund'),
    'paidSessions', (select count(*) from picked where kind = 'booking'),
    'discounts', (select coalesce(sum(offer_discount_paise), 0) from made),
    'gatewayDiscounts', (select coalesce(sum(gateway_discount_paise), 0) from made)
  );
$$;

revoke execute on function public.insights_money_parts(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.insights_money_total(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.insights_money(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  if not public.is_owner() then
    raise exception 'owners only' using errcode = '42501';
  end if;
  return (
    with picked as (
      select l.* from public.money_ledger l where l.at >= p_from and l.at < p_to
    )
    select jsonb_build_object(
      'now', public.insights_money_parts(p_from, p_to),
      'before', public.insights_money_parts(p_prev_from, p_prev_to),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'online', s.online, 'direct', s.direct, 'plans', s.plans, 'refunds', s.refunds) order by s.bucket)
          from (
            select date_trunc(case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end, day::timestamp)::date as bucket,
                   coalesce(sum(paise) filter (where kind = 'booking' and way = 'online'), 0)::bigint as online,
                   coalesce(sum(paise) filter (where kind = 'booking' and way = 'direct'), 0)::bigint as direct,
                   coalesce(sum(paise) filter (where kind in ('plan', 'credits')), 0)::bigint as plans,
                   coalesce(-sum(paise) filter (where kind = 'refund'), 0)::bigint as refunds
              from picked group by 1
          ) s
      ), '[]'::jsonb),
      'services', coalesce((
        select jsonb_agg(jsonb_build_object('slug', s.slug, 'paise', s.paise, 'count', s.n) order by s.paise desc, s.slug)
          from (select service_slug as slug, sum(paise)::bigint as paise, count(*)::integer as n
                  from picked where kind = 'booking' group by service_slug) s
      ), '[]'::jsonb),
      'refundReasons', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.reason, 'count', s.n, 'paise', s.paise) order by s.paise desc)
          from (select coalesce(reason, 'other') as reason, count(*)::integer as n, -sum(paise)::bigint as paise
                  from picked where kind = 'refund' group by 1) s
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- Website numbers for a period from the daily summaries (visitors are added up day by day).
create or replace function public.site_totals(p_from date, p_to date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'visitors', coalesce(sum(d.visitors), 0),
    'views', coalesce(sum(d.views), 0),
    'consult', coalesce(sum((d.steps ->> 'looked')::integer), 0),
    'form', coalesce(sum((d.steps ->> 'book')::integer), 0),
    'tool', coalesce(sum((d.steps ->> 'tool')::integer), 0)
  )
    from public.site_days d
   where d.day >= p_from and d.day < p_to;
$$;

revoke execute on function public.site_totals(date, date) from public, anon, authenticated;

create or replace function public.insights_headline(p_from timestamptz, p_to timestamptz, p_owner boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'bookings', (select count(*) from public.bookings b
                  where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')),
    'sessions', (select count(*) from public.bookings b
                  where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)),
    'newClients', (select count(*) from (
                    select b.contact_email from public.bookings b where public.went_through(b.status)
                     group by b.contact_email having min(b.created_at) >= p_from and min(b.created_at) < p_to) n),
    'visitors', (public.site_totals((p_from at time zone 'Asia/Kolkata')::date, (p_to at time zone 'Asia/Kolkata')::date) ->> 'visitors')::integer,
    'paymentProblems', (select count(*) from public.payment_failures f where f.at >= p_from and f.at < p_to and f.kind <> 'dropped'),
    'money', case when p_owner then public.insights_money_total(p_from, p_to) end
  );
$$;

revoke execute on function public.insights_headline(timestamptz, timestamptz, boolean) from public, anon, authenticated;

create or replace function public.insights_overview(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  site jsonb := public.site_totals((p_from at time zone 'Asia/Kolkata')::date, (p_to at time zone 'Asia/Kolkata')::date);
begin
  perform public.insights_check(p_from, p_to);
  return jsonb_build_object(
    'now', public.insights_headline(p_from, p_to, owner),
    'before', public.insights_headline(p_prev_from, p_prev_to, owner),
    'funnel', jsonb_build_object(
      'visitors', (site ->> 'visitors')::integer,
      'consult', (site ->> 'consult')::integer,
      'form', (site ->> 'form')::integer,
      'started', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to),
      'sent', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')),
      'confirmed', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to
                      and (b.status in ('confirmed', 'completed', 'no_show')
                           or exists (select 1 from public.booking_events e where e.booking_id = b.id and e.to_status = 'confirmed'))),
      'held', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and public.session_held(b.status, b.ends_at)),
      'again', (select count(*) from public.bookings b where b.made_by is null and b.created_at >= p_from and b.created_at < p_to and public.went_through(b.status)
                  and exists (select 1 from public.bookings o where o.contact_email = b.contact_email and o.created_at < b.created_at and public.went_through(o.status)))
    ),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'bookings', s.bookings, 'sessions', s.sessions) order by s.bucket)
        from (
          select k.bucket, sum(k.bookings)::integer as bookings, sum(k.sessions)::integer as sessions
            from (
              select public.insights_bucket(b.created_at, p_unit) as bucket, 1 as bookings, 0 as sessions
                from public.bookings b where b.created_at >= p_from and b.created_at < p_to and b.status not in ('held', 'expired')
              union all
              select public.insights_bucket(b.starts_at, p_unit), 0, 1
                from public.bookings b where b.starts_at >= p_from and b.starts_at < p_to and public.session_held(b.status, b.ends_at)
            ) k
           group by k.bucket
        ) s
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.insights_website(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d_from date := (p_from at time zone 'Asia/Kolkata')::date;
  d_to date := (p_to at time zone 'Asia/Kolkata')::date;
begin
  perform public.insights_check(p_from, p_to);
  return (
    with picked as (
      select d.* from public.site_days d where d.day >= d_from and d.day < d_to
    )
    select jsonb_build_object(
      'now', public.site_totals(d_from, d_to),
      'before', public.site_totals((p_prev_from at time zone 'Asia/Kolkata')::date, (p_prev_to at time zone 'Asia/Kolkata')::date),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'visitors', s.visitors, 'views', s.views) order by s.bucket)
          from (select date_trunc(case when p_unit in ('day', 'week', 'month') then p_unit else 'month' end, day::timestamp)::date as bucket,
                       sum(visitors)::integer as visitors, sum(views)::integer as views
                  from picked group by 1) s
      ), '[]'::jsonb),
      'pages', (select public.top_counts(public.sum_counts(pages), 15) from picked),
      'sources', (select public.top_counts(public.sum_counts(sources), 10) from picked),
      'devices', (select public.sum_counts(devices) from picked),
      'langs', (select public.sum_counts(langs) from picked),
      'since', (select min(day) from public.site_days)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment recovery
-- ---------------------------------------------------------------------------

-- The team's reminders to someone who couldn't pay: an email sent from the
-- dashboard, or a WhatsApp chat opened (when, and by whom).
create table public.payment_reminders (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete cascade,
  plan_order_id uuid references public.plan_orders (id) on delete cascade,
  kind text not null check (kind in ('email', 'whatsapp')),
  at timestamptz not null default now(),
  by_user uuid references auth.users (id) on delete set null,
  by_name text check (char_length(by_name) <= 120),
  check ((booking_id is null) <> (plan_order_id is null))
);

create index payment_reminders_booking_idx on public.payment_reminders (booking_id) where booking_id is not null;
create index payment_reminders_order_idx on public.payment_reminders (plan_order_id) where plan_order_id is not null;

alter table public.payment_reminders enable row level security;
revoke all on table public.payment_reminders from anon, authenticated;

-- A WhatsApp chat opened from Payment problems (owners and the team), noted with who opened it.
create or replace function public.note_payment_whatsapp(p_booking uuid, p_order uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  when_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (p_booking is null) = (p_order is null) then
    raise exception 'one of booking or order' using errcode = '22023';
  end if;
  insert into public.payment_reminders (booking_id, plan_order_id, kind, by_user, by_name)
  values (p_booking, p_order, 'whatsapp', me,
          (select coalesce(nullif(a.name, ''), a.email) from public.admin_emails a
            where a.email = lower((select u.email from auth.users u where u.id = me))))
  returning at into when_at;
  return when_at;
end;
$$;

revoke execute on function public.note_payment_whatsapp(uuid, uuid) from public, anon;
grant execute on function public.note_payment_whatsapp(uuid, uuid) to authenticated;

-- Whether a booking's or order's payment went through in the end:
-- recovered (paid it, or later booked the same consultation / bought the same
-- plan), other (later booked or bought something else), open (it can still
-- be paid) or lost.
create or replace function public.payment_outcome(p_booking uuid, p_order uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_booking is not null then (
      select case
        when public.went_through(b.status) or b.status in ('declined', 'refund_pending', 'refunded')
          or exists (select 1 from public.payments p where p.booking_id = b.id and p.status in ('authorized', 'captured', 'refunded')) then 'recovered'
        when b.status = 'held' and b.hold_expires_at > now() then 'open'
        when exists (select 1 from public.bookings o where o.contact_email = b.contact_email and o.created_at > b.created_at
                       and o.service_slug = b.service_slug and public.went_through(o.status)) then 'recovered'
        when exists (select 1 from public.bookings o where o.contact_email = b.contact_email and o.created_at > b.created_at
                       and public.went_through(o.status)) then 'other'
        else 'lost'
      end
      from public.bookings b where b.id = p_booking)
    else (
      select case
        when o.status = 'paid' then 'recovered'
        when o.status = 'cancelled' then 'lost'
        when o.pay_by is not null and o.pay_by > now() then 'open'
        when o.pay_by is null and o.kind = 'plan' and exists (
               select 1 from public.plan_orders x where x.email = o.email and x.kind = 'plan' and x.status = 'paid'
                  and x.created_at > o.created_at and x.plan_id is not distinct from o.plan_id) then 'recovered'
        when o.pay_by is null and o.kind = 'plan' and exists (
               select 1 from public.plan_orders x where x.email = o.email and x.kind = 'plan' and x.status = 'paid' and x.created_at > o.created_at) then 'other'
        else 'lost'
      end
      from public.plan_orders o where o.id = p_order)
  end;
$$;

revoke execute on function public.payment_outcome(uuid, uuid) from public, anon, authenticated;

-- The automatic follow-up skips anyone the team already emailed since their last try.
create or replace function public.claim_payment_followups(p_quiet interval default interval '1 hour', p_within interval default interval '2 days', p_limit integer default 20)
returns table (booking_id uuid, plan_order_id uuid, email text, tries integer, last_at timestamptz, last_kind text, last_category text, last_reason text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with latest as (
    select f.booking_id, f.plan_order_id, max(f.at) as last_at, count(*)::integer as tries
      from public.payment_failures f
     where f.at > now() - p_within
     group by f.booking_id, f.plan_order_id
    having max(f.at) <= now() - p_quiet
  ),
  due as (
    select l.*
      from latest l
     where not exists (select 1 from public.payment_followups u where u.booking_id = l.booking_id or u.plan_order_id = l.plan_order_id)
       and not exists (select 1 from public.payment_reminders r where r.kind = 'email' and r.at > l.last_at
                         and (r.booking_id = l.booking_id or r.plan_order_id = l.plan_order_id))
     order by l.last_at
     limit greatest(coalesce(p_limit, 20), 1)
  ),
  claimed as (
    insert into public.payment_followups (booking_id, plan_order_id)
    select d.booking_id, d.plan_order_id from due d
    on conflict do nothing
    returning payment_followups.booking_id, payment_followups.plan_order_id
  )
  select c.booking_id, c.plan_order_id, lf.email, d.tries, d.last_at, lf.kind, lf.category, lf.reason
    from claimed c
    join due d on d.booking_id is not distinct from c.booking_id and d.plan_order_id is not distinct from c.plan_order_id
    cross join lateral (
      select f.email, f.kind, f.category, f.reason
        from public.payment_failures f
       where f.booking_id is not distinct from c.booking_id and f.plan_order_id is not distinct from c.plan_order_id
       order by f.at desc
       limit 1
    ) lf;
end;
$$;

revoke execute on function public.claim_payment_followups(interval, interval, integer) from public, anon, authenticated;

-- A failed try's details for a reminder from the dashboard: tries so far and the last one.
create or replace function public.payment_trouble_of(p_booking uuid, p_order uuid)
returns table (email text, tries integer, last_category text, last_reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.email,
         (select count(*)::integer from public.payment_failures g
           where g.booking_id is not distinct from p_booking and g.plan_order_id is not distinct from p_order),
         f.category, f.reason
    from public.payment_failures f
   where f.booking_id is not distinct from p_booking and f.plan_order_id is not distinct from p_order
   order by f.at desc
   limit 1;
$$;

revoke execute on function public.payment_trouble_of(uuid, uuid) from public, anon, authenticated;

create or replace function public.insights_payments(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_prev_to timestamptz, p_unit text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.insights_check(p_from, p_to);
  return (
    with tries as (
      select f.* from public.payment_failures f where f.at >= p_from and f.at < p_to
    ),
    subjects as (
      select t.booking_id, t.plan_order_id, public.payment_outcome(t.booking_id, t.plan_order_id) as outcome
        from tries t group by t.booking_id, t.plan_order_id
    ),
    paid as (
      select (select count(*) from public.payment_failures f where f.booking_id = p.booking_id and f.kind = 'error') as failed
        from public.payments p
       where p.status in ('authorized', 'captured', 'refunded') and coalesce(p.authorized_at, p.captured_at, p.created_at) >= p_from and coalesce(p.authorized_at, p.captured_at, p.created_at) < p_to
      union all
      select (select count(*) from public.payment_failures f where f.plan_order_id = o.id and f.kind = 'error')
        from public.plan_orders o where o.status = 'paid' and o.created_at >= p_from and o.created_at < p_to
    )
    select jsonb_build_object(
      'now', public.insights_payment_counts(p_from, p_to),
      'before', public.insights_payment_counts(p_prev_from, p_prev_to),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('bucket', s.bucket, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened) order by s.bucket)
          from (select public.insights_bucket(at, p_unit) as bucket,
                       (count(*) filter (where kind = 'error'))::integer as errors,
                       (count(*) filter (where kind = 'dropped'))::integer as dropped,
                       (count(*) filter (where kind = 'not_opened'))::integer as not_opened
                  from tries group by 1) s
      ), '[]'::jsonb),
      'categories', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.category, 'count', s.n) order by s.n desc, s.category)
          from (select category, count(*)::integer as n from tries group by category) s
      ), '[]'::jsonb),
      'gateways', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.provider, 'errors', s.errors, 'dropped', s.dropped, 'notOpened', s.not_opened) order by s.errors desc, s.provider)
          from (select coalesce(nullif(provider, ''), 'unknown') as provider,
                       (count(*) filter (where kind = 'error'))::integer as errors,
                       (count(*) filter (where kind = 'dropped'))::integer as dropped,
                       (count(*) filter (where kind = 'not_opened'))::integer as not_opened
                  from tries group by 1) s
      ), '[]'::jsonb),
      'methods', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.method, 'count', s.n) order by s.n desc, s.method)
          from (select coalesce(method, 'unknown') as method, count(*)::integer as n from tries where kind = 'error' group by 1) s
      ), '[]'::jsonb),
      'outcomes', jsonb_build_object(
        'recovered', (select count(*) from subjects where outcome = 'recovered'),
        'other', (select count(*) from subjects where outcome = 'other'),
        'open', (select count(*) from subjects where outcome = 'open'),
        'lost', (select count(*) from subjects where outcome = 'lost')
      ),
      'tries', jsonb_build_object(
        'one', (select count(*) from paid where failed = 0),
        'two', (select count(*) from paid where failed = 1),
        'more', (select count(*) from paid where failed >= 2)
      ),
      'older', (select coalesce(sum(m.failures), 0) from public.payment_failure_months m
                 where m.month >= (p_from at time zone 'Asia/Kolkata')::date and m.month < (p_to at time zone 'Asia/Kolkata')::date)
    )
  );
end;
$$;

-- One page of who had payment problems, newest first, each with every try and
-- every reminder. `p_outcome`: all, lost, open, other or recovered.
create or replace function public.insights_payment_problems(p_from timestamptz, p_to timestamptz, p_outcome text default 'all', p_limit integer default 20, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
begin
  perform public.insights_check(p_from, p_to);
  return (
    with subjects as (
      select f.booking_id, f.plan_order_id, max(f.at) as last_at, public.payment_outcome(f.booking_id, f.plan_order_id) as outcome
        from public.payment_failures f
       where f.at >= p_from and f.at < p_to
       group by f.booking_id, f.plan_order_id
    ),
    kept as (
      select s.*, count(*) over () as total from subjects s
       where coalesce(p_outcome, 'all') = 'all' or s.outcome = p_outcome
       order by s.last_at desc
       limit least(greatest(coalesce(p_limit, 20), 1), 100)
      offset greatest(coalesce(p_offset, 0), 0)
    )
    select jsonb_build_object(
      'total', coalesce((select max(total) from kept), 0),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'bookingId', k.booking_id,
                 'orderId', k.plan_order_id,
                 'what', case when k.booking_id is not null then 'booking' when o.kind = 'credits' then 'credits' else 'plan' end,
                 'service', b.service_slug,
                 'plan', coalesce(o.snapshot -> 'name' ->> 'en', o.snapshot ->> 'name'),
                 'startsAt', b.starts_at,
                 'email', coalesce(b.contact_email, o.email),
                 'name', coalesce(b.contact_name, nullif(o.contact_name, ''), split_part(coalesce(b.contact_email, o.email), '@', 1)),
                 'phone', coalesce(nullif(b.contact_phone, ''), nullif(o.contact_phone, '')),
                 'locale', coalesce(b.locale, o.locale, 'en'),
                 'paise', case when owner then coalesce(b.amount_paise, o.amount_paise) end,
                 'outcome', k.outcome,
                 'lastAt', k.last_at,
                 'followedUp', (select u.sent_at from public.payment_followups u where u.outcome = 'emailed'
                                  and (u.booking_id = k.booking_id or u.plan_order_id = k.plan_order_id)),
                 'reminders', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'at', r.at, 'by', r.by_name) order by r.at)
                                          from public.payment_reminders r
                                         where r.booking_id is not distinct from k.booking_id and r.plan_order_id is not distinct from k.plan_order_id), '[]'::jsonb),
                 'tries', (select jsonb_agg(jsonb_build_object('at', f.at, 'kind', f.kind, 'category', f.category, 'provider', nullif(f.provider, ''),
                                                               'method', f.method, 'code', f.code, 'reason', f.reason, 'source', f.source) order by f.at)
                             from public.payment_failures f
                            where f.booking_id is not distinct from k.booking_id and f.plan_order_id is not distinct from k.plan_order_id)
               ) order by k.last_at desc)
          from kept k
          left join public.bookings b on b.id = k.booking_id
          left join public.plan_orders o on o.id = k.plan_order_id
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The sweep's tidy-up
-- ---------------------------------------------------------------------------

-- Summaries (today's, and earlier days' with newer visits than their
-- summary), journeys onto bookings, then what's past keeping: visits after 90
-- days, daily summaries after 5 years, payment problems after 13 months
-- (monthly totals stay). Returns how many rows went.
create or replace function public.tidy_insights()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.ist_today();
  cutoff date := (date_trunc('month', public.ist_today()::timestamp) - interval '13 months')::date;
  gone integer := 0;
  n integer;
  d date;
begin
  for d in
    select g::date
      from generate_series(today - 90, today, interval '1 day') g
     where exists (select 1 from public.site_visits v where v.day = g::date)
       and (g::date = today
            or not exists (select 1 from public.site_days s where s.day = g::date)
            or exists (select 1 from public.site_days s where s.day = g::date and not s.closed
                         and exists (select 1 from public.site_visits v where v.day = g::date and v.last_at > s.rolled_at)))
  loop
    perform public.roll_site_day(d);
  end loop;
  update public.site_days set closed = true where not closed and day < today - 1;

  perform public.copy_journeys();

  delete from public.site_visits where day < today - 90;
  get diagnostics n = row_count; gone := gone + n;
  delete from public.site_days where day < (today - interval '5 years')::date;
  get diagnostics n = row_count; gone := gone + n;

  insert into public.payment_failure_months as m (month, kind, category, provider, method, failures)
  select date_trunc('month', f.at at time zone 'Asia/Kolkata')::date, f.kind, f.category, f.provider, coalesce(f.method, ''), count(*)
    from public.payment_failures f
   where f.at < cutoff::timestamp at time zone 'Asia/Kolkata'
   group by 1, 2, 3, 4, 5
  on conflict (month, kind, category, provider, method) do update set failures = m.failures + excluded.failures;
  delete from public.payment_failures where at < cutoff::timestamp at time zone 'Asia/Kolkata';
  get diagnostics n = row_count; gone := gone + n;
  delete from public.payment_followups where sent_at < cutoff::timestamp at time zone 'Asia/Kolkata';
  delete from public.payment_reminders where at < cutoff::timestamp at time zone 'Asia/Kolkata';

  return gone;
end;
$$;

revoke execute on function public.tidy_insights() from public, anon, authenticated;
