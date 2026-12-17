-- =============================================================================
-- Vidhilikhit: insights by hand, for the Supabase SQL Editor
-- =============================================================================
--
-- READ-ONLY. Every query below only reads (SELECT); nothing is changed.
--
-- HOW TO RUN
--   Supabase → your project → SQL Editor → New query → paste this whole file.
--   Then select ONE query (from its "-- A1." / "-- B3." heading down to its
--   semicolon) and press Run (Cmd+Enter / Ctrl+Enter). The editor shows only
--   the result of the last query it runs, so run them one at a time.
--
-- WHICH PARTS WORK WHERE
--   Part A (bookings and clients)  works on production today.
--   Part B (website visitors)      needs the release with Insights Step 1
--                                  (tables site_visits, site_days, money_ledger…).
--                                  Before it, production says
--                                  "relation … does not exist". Works on test now.
--   Part C (signed-in clients)     needs Step 1.2 (planned, not released yet).
--
-- WORDS
--   visitor  one browser: an anonymous random ID kept on the device. No name,
--            phone or IP address. The same person on a phone and a laptop
--            counts as two visitors.
--   visit    one sitting. It ends after 30 minutes with nothing happening.
--   Never counted: Siddhesh and the team (in a browser where they're signed
--   in), robots, and browsers that ask not to be tracked.
--   All dates and times are India time. Each visit's details are kept 90 days;
--   the daily totals (site_days) are kept 5 years.
--
-- CHANGING THE PERIOD
--   "- 29" means the last 30 days including today ("- 6" = 7 days,
--   "- 89" = 90 days). Visit details only go back 90 days.
-- =============================================================================


-- #############################################################################
-- PART A: BOOKINGS AND CLIENTS (works on production today)
-- #############################################################################
-- "Went through" = waiting for Siddhesh, confirmed, held (completed) or
-- no-show: the same rule as the dashboard's "New clients" offer.


-- A1. Bookings month by month: made, went through, sessions held, called off.
select
  to_char(date_trunc('month', created_at at time zone 'Asia/Kolkata'), 'YYYY-MM') as month,
  count(*)                                                                         as bookings_made,
  count(*) filter (where status::text in ('awaiting_approval', 'confirmed', 'completed', 'no_show')) as went_through,
  count(*) filter (where status::text = 'completed')                               as sessions_held,
  count(*) filter (where status::text = 'no_show')                                 as no_shows,
  count(*) filter (where status::text in ('cancelled', 'declined', 'refund_pending', 'refunded', 'expired')) as called_off
from public.bookings
group by 1
order by 1 desc;


-- A2. Which consultations are booked most (last 90 days, bookings that went through).
select
  service_slug                       as consultation,
  count(*)                           as bookings,
  count(distinct lower(contact_email)) as different_clients,
  round(sum(amount_paise) / 100.0)   as rupees_booked   -- after offers, before any refund
from public.bookings
where created_at >= now() - interval '90 days'
  and status::text in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
group by 1
order by bookings desc;


-- A3. New and returning clients month by month.
-- New = their first booking that went through was that month.
with went_through as (
  select lower(contact_email) as email, created_at
  from public.bookings
  where status::text in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
),
firsts as (
  select email, min(created_at) as first_at from went_through group by email
)
select
  to_char(date_trunc('month', w.created_at at time zone 'Asia/Kolkata'), 'YYYY-MM') as month,
  count(distinct w.email)                                                          as clients_who_booked,
  count(distinct w.email) filter (where date_trunc('month', f.first_at at time zone 'Asia/Kolkata')
                                      = date_trunc('month', w.created_at at time zone 'Asia/Kolkata')) as new_clients,
  count(distinct w.email) filter (where date_trunc('month', f.first_at at time zone 'Asia/Kolkata')
                                      < date_trunc('month', w.created_at at time zone 'Asia/Kolkata')) as returning_clients
from went_through w
join firsts f on f.email = w.email
group by 1
order by 1 desc;


-- A4. Clients who booked most often (all time, bookings that went through).
select
  max(contact_name)                  as name,
  lower(contact_email)               as email,
  count(*)                           as bookings,
  min(created_at)::date              as first_booking,
  max(created_at)::date              as last_booking
from public.bookings
where status::text in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
group by lower(contact_email)
order by bookings desc, last_booking desc
limit 25;


-- #############################################################################
-- PART B: WEBSITE VISITORS (needs the Insights Step 1 release; works on test now)
-- #############################################################################
-- Steps a visit reached are kept as numbers added together ("steps"); the
-- queries test them with "&":
--   1 + 2 = 3  looked at consultations (the list or one consultation)
--   4          opened a booking page        8      chose a time
--   32         filled in contact details    64     opened the payment
--   128        paid                         65536  sent a booking
--   512        tapped WhatsApp              1024   tapped Call
--   2048       used a free tool (kundli, milan, manglik, panchang, horoscope)
-- While booking is on WhatsApp, the WhatsApp tap (512) is the booking step:
-- the steps after "opened a booking page" stay at zero.


-- B1. Today so far.
select
  count(distinct visitor)                                    as visitors,
  count(distinct visitor) filter (where new_visitor)         as new_visitors,
  count(*)                                                   as visits,
  coalesce(sum(views), 0)                                    as page_views,
  count(*) filter (where (steps & 3) > 0)                    as looked_at_consultations,
  count(*) filter (where (steps & 4) > 0)                    as opened_booking_page,
  count(*) filter (where (steps & 512) > 0)                  as tapped_whatsapp,
  count(*) filter (where (steps & 1024) > 0)                 as tapped_call,
  count(*) filter (where (steps & 2048) > 0)                 as used_free_tool
from public.site_visits
where day = public.ist_today();


-- B2. On the site about now: visits that sent something in the last 5 minutes,
-- with the page they last opened. (Someone reading one page for a long time
-- drops off this list until they open another page; Live now will fix that.)
select
  to_char(v.last_at at time zone 'Asia/Kolkata', 'HH24:MI')         as last_seen,
  round(extract(epoch from (v.last_at - v.started_at)) / 60)        as minutes_on_site,
  v.views                                                           as pages,
  (select e ->> 2
     from jsonb_array_elements(v.events) with ordinality as x(e, i)
    where e ->> 1 = 'view'
    order by i desc
    limit 1)                                                        as last_page,
  v.source, v.city, v.device,
  case when v.new_visitor then 'new' else 'returning' end           as visitor
from public.site_visits v
where v.last_at > now() - interval '5 minutes'
order by v.last_at desc;


-- B3. Day by day, last 30 days.
select
  day,
  count(distinct visitor)                                    as visitors,
  count(distinct visitor) filter (where new_visitor)         as new_visitors,
  count(*)                                                   as visits,
  sum(views)                                                 as page_views,
  count(*) filter (where (steps & 3) > 0)                    as looked_at_consultations,
  count(*) filter (where (steps & 4) > 0)                    as opened_booking_page,
  count(*) filter (where (steps & 512) > 0)                  as tapped_whatsapp
from public.site_visits
where day >= public.ist_today() - 29
group by day
order by day desc;


-- B4. Month by month, from the daily totals (kept 5 years).
-- "visitor_days" adds up each day's visitors: someone who came on 3 days counts 3.
-- On test, run "select public.tidy_insights();" first: test has no automatic sweep.
select
  to_char(day, 'YYYY-MM')        as month,
  sum(visitors)                  as visitor_days,
  sum(new_visitors)              as new_visitors,
  sum(visits)                    as visits,
  sum(views)                     as page_views
from public.site_days
group by 1
order by 1 desc;


-- B5. Where visitors came from (last 30 days), and what it led to.
-- "bookings" = bookings made in that visit (on the site, or by the team with
-- the visitor's Website code from WhatsApp).
select
  v.source,
  coalesce(v.medium, '-')                                    as medium,
  count(*)                                                   as visits,
  count(distinct v.visitor)                                  as visitors,
  count(*) filter (where (v.steps & 3) > 0)                  as looked_at_consultations,
  count(*) filter (where (v.steps & 512) > 0)                as tapped_whatsapp,
  count(distinct b.id)                                       as bookings
from public.site_visits v
left join public.bookings b
  on b.visit_id = v.id
 and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
where v.day >= public.ist_today() - 29
group by 1, 2
order by visits desc;


-- B6. Campaigns and tagged links (utm_campaign / utm_content), last 90 days.
select
  coalesce(v.campaign, '(no campaign)')                      as campaign,
  v.source,
  coalesce(v.content, '-')                                   as content,
  count(*)                                                   as visits,
  count(distinct v.visitor)                                  as visitors,
  count(*) filter (where (v.steps & 512) > 0)                as tapped_whatsapp,
  count(distinct b.id)                                       as bookings,
  min(v.day)                                                 as first_seen,
  max(v.day)                                                 as last_seen
from public.site_visits v
left join public.bookings b
  on b.visit_id = v.id
 and b.status in ('awaiting_approval', 'confirmed', 'completed', 'no_show')
where v.day >= public.ist_today() - 89
  and (v.campaign is not null or v.content is not null)
group by 1, 2, 3
order by visits desc;


-- B7. The Marketing page's saved links (last 30 days). Links with no visits show 0.
select
  l.name,
  l.source,
  coalesce(l.content, '-')                                   as content,
  case when l.archived_at is null then 'live' else 'archived' end as state,
  count(v.id)                                                as visits,
  count(distinct v.visitor)                                  as visitors,
  count(v.id) filter (where (v.steps & 3) > 0)               as looked_at_consultations,
  count(v.id) filter (where (v.steps & 512) > 0)             as tapped_whatsapp,
  to_char(max(v.last_at) at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') as last_visit
from public.marketing_links l
left join public.site_visits v
  on v.link = l.id
 and v.day >= public.ist_today() - 29
group by l.id
order by visits desc, l.name;


-- B8. Landing pages: where visits start (last 30 days), and how many left after one page.
select
  landing,
  count(*)                                                   as visits,
  count(distinct visitor)                                    as visitors,
  round(100.0 * count(*) filter (where views <= 1) / count(*), 1) as left_after_one_page_percent
from public.site_visits
where day >= public.ist_today() - 29
group by landing
order by visits desc
limit 25;


-- B9. Most viewed pages (last 30 days).
select
  e ->> 2                        as page,
  count(*)                       as views,
  count(distinct v.id)           as visits
from public.site_visits v,
     jsonb_array_elements(v.events) as e
where v.day >= public.ist_today() - 29
  and e ->> 1 = 'view'
group by 1
order by views desc
limit 30;


-- B10. Consultations: how many visits looked at each one, and how many opened its booking page (last 30 days).
with pages as (
  select
    v.id,
    substring(e ->> 2 from '^/(?:en|hi|mr)/services/([a-z0-9-]+)/$') as looked,
    substring(e ->> 2 from '^/(?:en|hi|mr)/book/([a-z0-9-]+)/$')     as booking_page
  from public.site_visits v,
       jsonb_array_elements(v.events) as e
  where v.day >= public.ist_today() - 29
    and e ->> 1 = 'view'
)
select
  coalesce(looked, booking_page)                             as consultation,
  count(distinct id) filter (where looked is not null)       as visits_that_looked,
  count(distinct id) filter (where booking_page is not null) as visits_that_opened_booking_page
from pages
where coalesce(looked, booking_page) is not null
  and coalesce(looked, booking_page) <> 'status'            -- the booking status page isn't a consultation
group by 1
order by visits_that_looked desc;


-- B11. The journey, step by step (last 30 days): how many visits reached each step.
select
  count(*)                                                   as visits,
  count(*) filter (where (steps & 3) > 0)                    as looked_at_consultations,
  count(*) filter (where (steps & 4) > 0)                    as opened_booking_page,
  count(*) filter (where (steps & 8) > 0)                    as chose_a_time,
  count(*) filter (where (steps & 32) > 0)                   as filled_contact,
  count(*) filter (where (steps & 64) > 0)                   as opened_payment,
  count(*) filter (where (steps & 128) > 0)                  as paid,
  count(*) filter (where (steps & 65536) > 0)                as sent_booking,
  count(*) filter (where (steps & 512) > 0)                  as tapped_whatsapp,
  count(*) filter (where (steps & 2048) > 0)                 as used_free_tool
from public.site_visits
where day >= public.ist_today() - 29;


-- B12. Phones or computers, languages, and the top 15 cities (last 30 days).
select 'device' as what, device as value, count(*) as visits
from public.site_visits where day >= public.ist_today() - 29 group by device
union all
select 'language', lang, count(*)
from public.site_visits where day >= public.ist_today() - 29 group by lang
union all
(select 'city', coalesce(city, '(unknown)'), count(*)
   from public.site_visits where day >= public.ist_today() - 29
  group by city order by 3 desc limit 15)
order by 1, 3 desc;


-- B13. What time of day visits start (India time, last 30 days).
select
  to_char(started_at at time zone 'Asia/Kolkata', 'HH24') || ':00' as hour,
  count(*)                                                   as visits,
  count(*) filter (where (steps & 512) > 0)                  as tapped_whatsapp
from public.site_visits
where day >= public.ist_today() - 29
group by 1
order by 1;


-- B14. Which day of the week (last 90 days).
select
  to_char(day, 'ID Dy')                                      as weekday,   -- 1 Mon … 7 Sun
  count(*)                                                   as visits,
  count(distinct visitor)                                    as visitors,
  count(*) filter (where (steps & 512) > 0)                  as tapped_whatsapp
from public.site_visits
where day >= public.ist_today() - 89
group by 1
order by 1;


-- B15. New and returning visitors week by week (weeks start on Monday).
-- New = their first visit on that device was that week.
select
  date_trunc('week', day)::date                              as week_from,
  count(distinct visitor)                                    as visitors,
  count(distinct visitor) filter (where new_visitor)         as new_visitors,
  count(distinct visitor) - count(distinct visitor) filter (where new_visitor) as returning_visitors
from public.site_visits
group by 1
order by 1 desc;


-- B16. Look up a WhatsApp "Website code": every visit of the visitor behind it.
-- Put the code from the end of the WhatsApp message between the quotes, keeping
-- the % after it (an older 4-character code then finds the 6-character one it starts).
with who as (
  select visitor from public.site_visits
  where ref like 'VL-7K2QM8%'                                -- ← the code
  order by last_at desc
  limit 1
)
select
  to_char(v.started_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') as started,
  round(extract(epoch from (v.last_at - v.started_at)) / 60) as minutes,
  v.source, v.medium, v.campaign, v.city, v.device,
  (select string_agg(e ->> 2, '  →  ' order by i)
     from jsonb_array_elements(v.events) with ordinality as x(e, i)
    where e ->> 1 = 'view')                                  as pages_in_order
from public.site_visits v
join who on who.visitor = v.visitor
order by v.started_at desc;


-- B17. Recent bookings and how each person found the site (last 90 days).
-- Only bookings linked to a visit: made on the website, or by the team with
-- the Website code from WhatsApp.
select
  b.reference,
  to_char(b.created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY')       as made,
  b.service_slug                                                         as consultation,
  b.status,
  v.source                                                               as came_from_this_visit,
  v.campaign,
  (select f.source from public.site_visits f
    where f.visitor = b.visitor_id order by f.started_at limit 1)        as first_ever_source,
  (select min(f.day) from public.site_visits f
    where f.visitor = b.visitor_id)                                      as first_visit,
  (select count(*) from public.site_visits f
    where f.visitor = b.visitor_id and f.started_at <= b.created_at)     as visits_before_booking
from public.bookings b
left join public.site_visits v on v.id = b.visit_id
where b.visitor_id is not null
  and b.created_at >= now() - interval '90 days'
order by b.created_at desc;


-- B18. Money in and out, month by month (the day money actually moved).
-- booking / plan / credits = money in (online or paid directly); refund = money out (negative).
select
  to_char(day, 'YYYY-MM')        as month,
  kind,
  count(*)                       as entries,
  round(sum(paise) / 100.0)      as rupees
from public.money_ledger
group by 1, 2
order by 1 desc, 2;


-- B19. Payment problems (last 30 days): why online payments failed.
-- Empty while booking is on WhatsApp (nobody pays online).
select
  category,
  provider                       as gateway,
  count(*)                       as failed_tries,
  count(distinct email)          as people
from public.payment_failures
where at >= now() - interval '30 days'
group by 1, 2
order by failed_tries desc;


-- #############################################################################
-- PART C: SIGNED-IN CLIENTS (needs Step 1.2, not released yet)
-- #############################################################################


-- C1. Signed-in clients who visited in the last 30 days, and what they did.
select
  pr.full_name                                               as name,
  pr.email,
  count(*)                                                   as visits,
  to_char(max(v.last_at) at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') as last_visit,
  bool_or((v.steps & 3) > 0)                                 as looked_at_consultations,
  bool_or((v.steps & 4) > 0)                                 as opened_booking_page,
  bool_or((v.steps & 512) > 0)                               as tapped_whatsapp,
  count(distinct b.id)                                       as bookings_made_in_these_visits
from public.visit_people p
join public.profiles pr on pr.id = p.person
join public.site_visits v on v.id = p.visit
left join public.bookings b on b.visit_id = v.id
where v.day >= public.ist_today() - 29
group by pr.id
order by max(v.last_at) desc;
