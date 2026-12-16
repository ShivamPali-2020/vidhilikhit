-- The dashboard's Marketing page (docs/dashboard/marketing.md): links Siddhesh
-- and the team save, each with its own results.
--
-- * `marketing_links`: a saved link: its name, where it's posted (the tags it
--   carries), which page it opens, an optional occasion and offer code. Its
--   ID is the link's `utm_id`, so renaming it never mixes up the numbers.
--   Owners and the team make, edit and archive links; nobody deletes one, so
--   its numbers stay true. Once it has visits, where it points is fixed.
-- * Email campaigns are links too: their emails tag their links with
--   `utm_id = em-<the start of the campaign's ID>` (`email_link_id()`).
-- * `marketing_link_days`: each link's day (visits, visitors, who looked at
--   consultations or opened a booking page, chats, pages, consultations,
--   cities, devices), rolled up by the sweep with `site_days` and kept as
--   long as the link.
-- * A booking counts for the last link its visitor came through before it
--   (`booking_link()`): from the visits while they're kept, then from the
--   booking's journey.
-- * Read through `marketing_overview()` and `marketing_link_story()`: owners
--   and the team, money (₹) for owners only.

-- ---------------------------------------------------------------------------
-- Links
-- ---------------------------------------------------------------------------

-- A new link ID: 6 letters and digits that can't be misread (no i, l, o, 0, 1).
create or replace function public.new_link_id()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::integer, 1), '')
    from generate_series(1, 6);
$$;

create table public.marketing_links (
  id text primary key default public.new_link_id() check (id ~ '^[a-z0-9]{6}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- The place it's posted (the New link tiles: instagram-bio, whatsapp-status, print…), and the tags that come with it.
  place text not null check (place ~ '^[a-z0-9-]{1,30}$'),
  source text not null check (source ~ '^[a-z0-9][a-z0-9._-]{0,39}$'),
  medium text check (medium ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  content text check (content ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  -- The occasion as typed ("Diwali 2026"), and the word in the link (`utm_campaign`, "diwali-2026").
  occasion text check (char_length(btrim(occasion)) between 1 and 60),
  campaign text check (campaign ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  -- The page it opens (after the language: "/", "/services/", "/services/career-consultation/", "/kundli/"), and its language.
  page text not null default '/' check (page ~ '^/([a-z0-9-]+/){0,3}$'),
  lang text not null default 'en' check (lang in ('en', 'hi', 'mr')),
  -- An offer code the link fills in (`?code=`), from Offers.
  offer_code text check (offer_code ~ '^[A-Z0-9-]{3,20}$'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  -- Who made it, as the team knows them (their name, else email), kept if they leave the team.
  created_by_name text check (char_length(created_by_name) <= 254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Hidden from the page; the link keeps working and counting.
  archived_at timestamptz
);

comment on table public.marketing_links is
  'Saved links of the Marketing page (id = the link''s utm_id). Owners and the team make, edit and archive them; never deleted.';

-- Who made it, on the way in; where it points can't change once it has visits.
create or replace function public.marketing_link_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_by_name := (
      select coalesce(nullif(btrim(a.name), ''), a.email)
        from public.admin_emails a
        join auth.users u on lower(u.email) = lower(a.email)
       where u.id = auth.uid()
    );
    new.created_at := now();
    new.updated_at := now();
    new.archived_at := null;
    return new;
  end if;
  if new.id <> old.id or new.created_by is distinct from old.created_by or new.created_by_name is distinct from old.created_by_name or new.created_at <> old.created_at then
    raise exception 'a link''s ID and maker stay as they are' using errcode = '22023';
  end if;
  if (new.place, new.source, new.medium, new.content, new.campaign, new.page, new.lang, new.offer_code)
       is distinct from (old.place, old.source, old.medium, old.content, old.campaign, old.page, old.lang, old.offer_code)
     and (exists (select 1 from public.site_visits v where v.link = old.id)
          or exists (select 1 from public.marketing_link_days d where d.link = old.id)) then
    raise exception 'link_in_use: where a link points can''t change once it has visits' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create table public.marketing_link_days (
  link text not null check (link ~ '^[a-z0-9][a-z0-9._-]{0,39}$'),
  day date not null,
  visits integer not null default 0,
  visitors integer not null default 0,
  new_visitors integer not null default 0,
  -- Visits that looked at consultations (the list, a consultation or a booking page), opened a booking page, and tapped WhatsApp or call.
  looked integer not null default 0,
  book_pages integer not null default 0,
  chats integer not null default 0,
  -- { key: visits } (pages: views; top 10 each, the rest as "other").
  pages jsonb not null default '{}'::jsonb,
  services jsonb not null default '{}'::jsonb,
  cities jsonb not null default '{}'::jsonb,
  devices jsonb not null default '{}'::jsonb,
  rolled_at timestamptz not null default now(),
  primary key (link, day)
);

comment on table public.marketing_link_days is 'Each saved or email link''s day of visits (no visitor IDs), rolled by the sweep; kept as long as the link.';

create trigger marketing_links_guard
  before insert or update on public.marketing_links
  for each row execute function public.marketing_link_guard();

alter table public.marketing_links enable row level security;
alter table public.marketing_link_days enable row level security;
revoke all on table public.marketing_links from anon, authenticated;
revoke all on table public.marketing_link_days from anon, authenticated;
grant select, insert, update (name, place, source, medium, content, occasion, campaign, page, lang, offer_code, archived_at) on table public.marketing_links to authenticated;

create policy "Staff read links" on public.marketing_links for select to authenticated using (public.is_admin());
create policy "Staff make links" on public.marketing_links for insert to authenticated with check (public.is_admin());
create policy "Staff edit links" on public.marketing_links for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- An email campaign's link ID (src/lib/marketing/links.ts → emailLinkId, kept the same; a test checks).
create or replace function public.email_link_id(p_campaign uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'em-' || left(replace(p_campaign::text, '-', ''), 8);
$$;

-- Every link with results: the saved links, and email campaigns that went out.
create or replace view public.marketing_link_ids as
  select l.id as link, 'link'::text as kind from public.marketing_links l
  union all
  select public.email_link_id(c.id), 'email' from public.email_campaigns c where c.status in ('sending', 'sent', 'cancelled');

revoke all on table public.marketing_link_ids from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Each link's day
-- ---------------------------------------------------------------------------

-- A day's results for every link with visits that day (made again while the day can still change).
create or replace function public.roll_link_day(p_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.marketing_link_days where day = p_day;
  insert into public.marketing_link_days (link, day, visits, visitors, new_visitors, looked, book_pages, chats, pages, services, cities, devices, rolled_at)
  with visits as (
    select v.* from public.site_visits v
     where v.day = p_day and v.link in (select k.link from public.marketing_link_ids k)
  ),
  viewed as (
    select w.link, w.id, e ->> 2 as path
      from visits w, jsonb_array_elements(w.events) e
     where e ->> 1 = 'view'
  ),
  looked as (
    select distinct w.link, w.id, substring(w.path from '^/(?:en|hi|mr)/(?:services|book)/([a-z0-9-]+)/$') as slug
      from viewed w
  )
  select l.link, p_day,
         count(*),
         count(distinct l.visitor),
         count(distinct l.visitor) filter (where l.new_visitor),
         count(*) filter (where (l.steps & 7) <> 0),
         count(*) filter (where (l.steps & 4) <> 0),
         count(*) filter (where (l.steps & 1536) <> 0),
         (select public.top_counts(coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb), 10)
            from (select w.path as k, count(*) as n from viewed w where w.link = l.link and w.path is not null group by 1) x),
         (select coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb)
            from (select s.slug as k, count(*) as n from looked s where s.link = l.link and s.slug is not null and s.slug <> 'status' group by 1) x),
         (select public.top_counts(coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb), 10)
            from (select v.city as k, count(*) as n from visits v where v.link = l.link and v.city is not null group by 1) x),
         (select coalesce(jsonb_object_agg(x.k, x.n), '{}'::jsonb)
            from (select v.device as k, count(*) as n from visits v where v.link = l.link group by 1) x),
         now()
    from visits l
   group by l.link;
end;
$$;

-- The last link a visitor came through before a booking made at `p_at`: from
-- the visits while they're kept, else from the booking's journey.
create or replace function public.booking_link(p_booking uuid, p_visitor uuid, p_at timestamptz)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select v.link from public.site_visits v
      where v.visitor = p_visitor and v.link is not null and v.started_at <= p_at
        and v.link in (select k.link from public.marketing_link_ids k)
      order by v.started_at desc
      limit 1),
    (select x.link
       from public.journeys j,
            jsonb_array_elements_text(case when jsonb_typeof(j.journey -> 'links') = 'array' then j.journey -> 'links' else '[]'::jsonb end) with ordinality x(link, n)
      where j.booking_id = p_booking and x.link in (select k.link from public.marketing_link_ids k)
      order by x.n desc
      limit 1)
  );
$$;

-- Bookings that went through (waiting, confirmed, held, no-show) made from `p_from` (null: ever), each with its link and what it brought (net of refunds).
create or replace function public.link_bookings(p_from date)
returns table (booking_id uuid, link text, made_at timestamptz, service_slug text, contact_name text, paise bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, public.booking_link(b.id, b.visitor_id, b.created_at), b.created_at, b.service_slug, b.contact_name,
         coalesce((select sum(m.paise) from public.money_ledger m where m.booking_id = b.id), 0)::bigint
    from public.bookings b
   where b.visitor_id is not null
     and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
     and (p_from is null or b.created_at >= p_from::timestamp at time zone 'Asia/Kolkata');
$$;

-- ---------------------------------------------------------------------------
-- The page
-- ---------------------------------------------------------------------------

-- Every link with its results over the last `p_days` days (null: ever), and a
-- 30-day line of visits. Sent email campaigns too, for owners. Money is null for the team.
create or replace function public.marketing_overview(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  today date := public.ist_today();
  since date := case when p_days is null then null else public.ist_today() - (greatest(p_days, 1) - 1) end;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (
    with keys as (
      select k.link, k.kind from public.marketing_link_ids k where k.kind = 'link' or owner
    ),
    totals as (
      select d.link,
             sum(d.visits)::integer as visits, sum(d.visitors)::integer as visitors, sum(d.new_visitors)::integer as new_visitors,
             sum(d.looked)::integer as looked, sum(d.book_pages)::integer as book_pages, sum(d.chats)::integer as chats
        from public.marketing_link_days d
       where d.link in (select link from keys) and (since is null or d.day >= since)
       group by d.link
    ),
    seen as (
      select d.link, min(d.day) as first_day, max(d.day) as last_day
        from public.marketing_link_days d
       where d.link in (select link from keys) and d.visits > 0
       group by d.link
    ),
    booked as (
      select b.link, count(*)::integer as bookings, sum(b.paise)::bigint as paise
        from public.link_bookings(since) b
       where b.link in (select link from keys)
       group by b.link
    ),
    numbers as (
      select k.link,
             jsonb_build_object(
               'visits', coalesce(t.visits, 0), 'visitors', coalesce(t.visitors, 0), 'newVisitors', coalesce(t.new_visitors, 0),
               'looked', coalesce(t.looked, 0), 'bookPages', coalesce(t.book_pages, 0), 'chats', coalesce(t.chats, 0),
               'bookings', coalesce(b.bookings, 0), 'paise', case when owner then coalesce(b.paise, 0) end,
               'firstVisit', s.first_day, 'lastVisit', s.last_day,
               'spark', (select jsonb_agg(coalesce(d.visits, 0) order by g.day)
                           from generate_series(today - 29, today, interval '1 day') g(day)
                           left join public.marketing_link_days d on d.link = k.link and d.day = g.day::date)
             ) as numbers
        from keys k
        left join totals t on t.link = k.link
        left join seen s on s.link = k.link
        left join booked b on b.link = k.link
    )
    select jsonb_build_object(
      'owner', owner,
      'links', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', l.id, 'name', l.name, 'place', l.place, 'source', l.source, 'medium', l.medium, 'content', l.content,
                 'occasion', l.occasion, 'campaign', l.campaign, 'page', l.page, 'lang', l.lang, 'offerCode', l.offer_code,
                 'createdByName', l.created_by_name, 'createdAt', l.created_at, 'archivedAt', l.archived_at
               ) || n.numbers order by l.created_at desc)
          from public.marketing_links l
          join numbers n on n.link = l.id
      ), '[]'::jsonb),
      'emails', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', c.id, 'link', public.email_link_id(c.id), 'subject', c.subject, 'kind', c.kind,
                 'sentAt', coalesce(c.started_at, c.send_at, c.updated_at), 'recipients', c.recipients
               ) || n.numbers order by coalesce(c.started_at, c.send_at, c.updated_at) desc)
          from public.email_campaigns c
          join numbers n on n.link = public.email_link_id(c.id)
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- One link's story over the last `p_days` days (null: ever): the funnel, each
-- day, what they looked at, where from, devices, the bookings it brought and
-- the latest steps (anonymous, city only). An email campaign's link is for owners.
create or replace function public.marketing_link_story(p_link text, p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := public.is_owner();
  today date := public.ist_today();
  since date := case when p_days is null then null else public.ist_today() - (greatest(p_days, 1) - 1) end;
  link_kind text;
  first_day date;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select k.kind into link_kind from public.marketing_link_ids k where k.link = p_link limit 1;
  if link_kind is null or (link_kind = 'email' and not owner) then
    return null;
  end if;
  select min(d.day) into first_day from public.marketing_link_days d where d.link = p_link and d.visits > 0;
  return (
    with days as (
      select d.* from public.marketing_link_days d where d.link = p_link and (since is null or d.day >= since)
    ),
    booked as (
      select b.* from public.link_bookings(since) b where b.link = p_link
    ),
    sum_map as (
      select 'pages' as what, e.key, sum(e.value::bigint) as n from days d, jsonb_each_text(d.pages) e group by e.key
      union all
      select 'services', e.key, sum(e.value::bigint) from days d, jsonb_each_text(d.services) e group by e.key
      union all
      select 'cities', e.key, sum(e.value::bigint) from days d, jsonb_each_text(d.cities) e group by e.key
      union all
      select 'devices', e.key, sum(e.value::bigint) from days d, jsonb_each_text(d.devices) e group by e.key
    ),
    recent as (
      select v.id, v.started_at, v.city, v.new_visitor, v.events
        from public.site_visits v
       where v.link = p_link
       order by v.last_at desc
       limit 12
    ),
    feed as (
      select r.started_at + make_interval(secs => (e ->> 0)::double precision) as at, r.city, r.new_visitor, e ->> 1 as what, e ->> 2 as detail
        from recent r, jsonb_array_elements(r.events) e
       where e ->> 1 in ('view', 'whatsapp', 'call', 'time', 'pay', 'paid', 'booked', 'plan')
    )
    select jsonb_build_object(
      'owner', owner,
      'kind', link_kind,
      'link', (select jsonb_build_object(
                 'id', l.id, 'name', l.name, 'place', l.place, 'source', l.source, 'medium', l.medium, 'content', l.content,
                 'occasion', l.occasion, 'campaign', l.campaign, 'page', l.page, 'lang', l.lang, 'offerCode', l.offer_code,
                 'createdByName', l.created_by_name, 'createdAt', l.created_at, 'archivedAt', l.archived_at,
                 'hasVisits', exists (select 1 from public.site_visits v where v.link = l.id) or exists (select 1 from public.marketing_link_days d where d.link = l.id))
                 from public.marketing_links l where l.id = p_link),
      'email', (select jsonb_build_object('id', c.id, 'link', p_link, 'subject', c.subject, 'kind', c.kind,
                                          'sentAt', coalesce(c.started_at, c.send_at, c.updated_at), 'recipients', c.recipients)
                  from public.email_campaigns c where link_kind = 'email' and public.email_link_id(c.id) = p_link limit 1),
      'totals', jsonb_build_object(
        'visits', (select coalesce(sum(visits), 0) from days), 'visitors', (select coalesce(sum(visitors), 0) from days),
        'newVisitors', (select coalesce(sum(new_visitors), 0) from days), 'looked', (select coalesce(sum(looked), 0) from days),
        'bookPages', (select coalesce(sum(book_pages), 0) from days), 'chats', (select coalesce(sum(chats), 0) from days),
        'bookings', (select count(*) from booked), 'paise', case when owner then (select coalesce(sum(paise), 0) from booked) end,
        'firstVisit', first_day, 'lastVisit', (select max(day) from public.marketing_link_days d where d.link = p_link and d.visits > 0)
      ),
      'days', coalesce((
        select jsonb_agg(jsonb_build_object('day', g.day::date, 'visits', coalesce(d.visits, 0), 'chats', coalesce(d.chats, 0)) order by g.day)
          from generate_series(coalesce(since, first_day, today), today, interval '1 day') g(day)
          left join public.marketing_link_days d on d.link = p_link and d.day = g.day::date
      ), '[]'::jsonb),
      'pages', coalesce((select public.top_counts(jsonb_object_agg(key, n), 8) from sum_map where what = 'pages'), '{}'::jsonb),
      'services', coalesce((select public.top_counts(jsonb_object_agg(key, n), 8) from sum_map where what = 'services'), '{}'::jsonb),
      'cities', coalesce((select public.top_counts(jsonb_object_agg(key, n), 8) from sum_map where what = 'cities'), '{}'::jsonb),
      'devices', coalesce((select jsonb_object_agg(key, n) from sum_map where what = 'devices'), '{}'::jsonb),
      'bookings', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.booking_id, 'at', x.made_at, 'service', x.service_slug, 'name', x.contact_name,
                                            'paise', case when owner then x.paise end) order by x.made_at desc)
          from (select * from booked order by made_at desc limit 20) x
      ), '[]'::jsonb),
      'feed', coalesce((
        select jsonb_agg(jsonb_build_object('at', f.at, 'city', f.city, 'isNew', f.new_visitor, 'what', f.what, 'detail', f.detail) order by f.at desc)
          from (select * from feed order by at desc limit 15) f
      ), '[]'::jsonb)
    )
  );
end;
$$;

revoke execute on function public.new_link_id() from public, anon;
revoke execute on function public.marketing_link_guard() from public, anon, authenticated;
revoke execute on function public.roll_link_day(date) from public, anon, authenticated;
revoke execute on function public.booking_link(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.link_bookings(date) from public, anon, authenticated;
revoke execute on function public.marketing_overview(integer) from public, anon;
revoke execute on function public.marketing_link_story(text, integer) from public, anon;
grant execute on function public.new_link_id() to authenticated;
grant execute on function public.marketing_overview(integer) to authenticated;
grant execute on function public.marketing_link_story(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- The sweep's tidy-up (as before), now rolling each link's day with the site's
-- ---------------------------------------------------------------------------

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
    perform public.roll_link_day(d);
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
