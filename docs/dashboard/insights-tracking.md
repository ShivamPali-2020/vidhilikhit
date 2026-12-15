# Insights tracking: visitors, visits and journeys

How the website counts visitors for the dashboard's Insights, what each number means, and how to check it yourself. The short version for the dashboard is in `docs/dashboard/SKILL.md` → Insights → Tracking; the database side is in `docs/supabase/SKILL.md` → Insights (migration `20261220090000_insights_tracking.sql`).

No cookies, no names, no IP addresses. A visitor is a random ID their browser makes and keeps. The privacy policy (`src/content/<lang>/privacy.json`) says this in plain words: change it whenever this changes.

## The words

| Word | Means |
|---|---|
| **Visitor** | One browser on one device: an anonymous random ID (`visitor`), the same on every visit. |
| **Visit** | One sitting on the website (`id`): it ends after **30 minutes** with nothing happening. One row in `site_visits`. |
| **Page view** | A website page opened during a visit (`views`). |
| **Step** | Something reached during a visit: a page kind (the consultations list, a free tool…) or an action (chose a time, tapped WhatsApp, paid…). Stored together as one number (`steps`). |
| **Event** | One thing that happened, in order, with its time: a page view or a step (`events`). |
| **Journey** | What a visitor did up to a booking, copied onto the booking (`journeys`). |
| **Ref** | The visitor's short code, like `VL-7K2Q`, added to WhatsApp messages from the site. |

## Who counts as a visitor

The first time a browser opens a website page, it makes a random visitor ID and keeps it in `localStorage` (key `vl-journey`, with the current visit). Every later visit from that browser carries the same ID, so returning visitors are recognised.

The same person shows up as **a different visitor** when they use:
- another device, or another browser on the same device;
- a private (incognito) window: each new private session is new;
- the same browser after clearing the site's data;
- the same browser after **13 months** away (the ID is forgotten and a new one made).

So "visitors" is a little more than the number of real people. `new_visitor` is true on the visit in which the ID was made (a first visit on that browser).

## When a visit starts and ends

- It starts on the first page opened, and stays alive while anything happens (a page, a step, a tap).
- After **30 minutes** of nothing, the next thing starts a **new visit**: a new row, same visitor. Coming back within 30 minutes carries on the same row (its `started_at` stays, and `steps`, `views` and `events` grow).
- A visit belongs to the **India day it started** (`day`), even if it runs past midnight.
- A tab left open and used again later is a new visit. If the only "referrer" is our own site, it keeps the last visit's source rather than counting as `direct`.

## Where a visit came from

Worked out once, at the start of each visit (`trafficSource()` in `src/lib/insights/visits.ts`):

1. **`utm_source`** in the link, cleaned to lowercase letters, digits, `.`, `-`, `_` (`?utm_source=Insta Bio` → `insta-bio`).
2. Else **the site that sent them**, named when well known: `google`, `search` (Bing, DuckDuckGo, Yahoo, Yandex, Ecosia), `instagram`, `facebook`, `youtube`, `whatsapp`, `x`, `linkedin`, `pinterest`, `telegram`, `ai` (ChatGPT, Perplexity, Gemini, Claude, Copilot); any other site by its name (`astro-blog.com` → `astro-blog`).
3. Else **`direct`**: the address typed, a bookmark, or an app that hides where the link was (WhatsApp and Instagram apps often do).

`campaign` is `utm_campaign` (same cleaning). `landing` is the visit's first page. Tip: links in bios, posts and ads should carry `?utm_source=instagram&utm_campaign=diwali` so they aren't counted as `direct`.

Also kept per visit: `device` (`mobile`, `tablet` or `desktop`, from the browser's user agent), `lang` (from the landing page: `en`, `hi`, `mr`), and `city`, `region`, `country` (below).

## Steps

Each step has its own number (a power of two). The `steps` column is the **sum of the steps reached** in the visit; each counts once, however often it happens.

| Number | Step | Set when | By |
|---:|---|---|---|
| 1 | `consultations` | The consultations list opened (`/xx/services/`) | page |
| 2 | `consultation` | A consultation's page opened (`/xx/services/<slug>/`) | page |
| 4 | `book` | A booking page opened (`/xx/book/<slug>/`) | page |
| 8 | `time` | A time chosen on the booking page | browser |
| 16 | `details` | The details step done | browser |
| 32 | `contact` | The contact step done | browser |
| 64 | `pay` | The payment window opened | browser |
| 128 | `paid` | Paid (a booking, or `"plan"`) | browser |
| 256 | `failed` | The payment window failed (`error`) or was closed without paying (`closed`) | browser |
| 512 | `whatsapp` | A WhatsApp link or the WhatsApp composer tapped | browser |
| 1024 | `call` | A phone link tapped | browser |
| 2048 | `tool` | A free tool opened (Kundli, Kundli Milan, Manglik, Panchang, Rashifal) | page |
| 4096 | `code` | An offer code tried | browser |
| 8192 | `code_ok` | The code applied | browser |
| 16384 | `code_bad` | The code was refused (detail says why) | browser |
| 32768 | `plan` | A plan's payment window opened | browser |
| 65536 | `booked` | A booking sent (free, with a credit, or paid) | browser |

"page" steps come from the pages viewed (`pageSteps()`); "browser" steps are said by the website's flows (`track()`). The list is `JOURNEY_STEPS` in `src/lib/insights/journey.ts` and `journey_steps()` in SQL; a test keeps them the same. **Add a step in both, never renumber one.**

**Reading the number** — take away the biggest step that fits, again and again:
- `513` = 512 + 1 → opened the consultations list, tapped WhatsApp.
- `2561` = 2048 + 512 + 1 → the same, and opened a free tool.
- `65791` = 65536 + 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 → the whole way: consultations list, a consultation, its booking page, a time, details, contact, the payment window, paid, booked.

Or let the database read it (query below).

## Events

`events` is the visit in order: `[seconds after the visit started, what, detail]`.
- `what` is `"view"` (detail: the page) or a step name (detail: the consultation's slug for booking steps, the page for `whatsapp` and `call`, `"composer"` for the WhatsApp composer, `CODE:status` for codes, `error` or `closed` for `failed`, the plan for `plan`).
- The same step twice in a row with the same detail is noted once (page views always count).
- The **first 80** events of a visit are kept; after that `views` and `steps` still count, only the list stops growing.

Example: `[[0,"view","/en/"],[14,"view","/en/services/"],[41,"whatsapp","/en/services/"],[310,"view","/en/kundli/"]]`.

## How it reaches the database

```
Browser (tracker.ts) ──sendBeacon──► /e  (Cloudflare Worker, src/worker/index.ts)
                                        │  drops robots and data centres, adds the city,
                                        │  never passes the IP on
                                        ▼
                         backend POST /api/e (events.ts) ──► record_visit_events() ──► site_visits
```

- The browser collects events and sends them in one small message: on the next page, **10 seconds** after a step, at 20 events, when the tab is hidden or closed, and straight away on a WhatsApp or phone tap. A page view is noted once the page is idle, so tracking never slows a page down.
- So a visit's row appears within seconds and is updated as more arrives.
- On `npm run dev` the browser sends straight to the backend's `/api/e` (no Worker, so no city).

## Who isn't counted

- **Siddhesh and the team**, in any browser where they're signed in as staff (it counts again after signing out).
- Browsers with **Do Not Track** on.
- Automated browsers (tests, scrapers: `navigator.webdriver`).
- **Robots** by their user agent (search crawlers, link previews, monitoring tools; `isBot()`), dropped by the Worker and again by the backend.
- Traffic from **data centres** (AWS, Google Cloud, Azure, DigitalOcean…). Cloudflare WARP and iCloud Private Relay are real people and are kept.
- The dashboard itself (tracking runs only in the website's layout), and browsers that block storage.

## City

From Cloudflare, worked out from the network at that moment; the IP address is never passed on or stored. It's city-level and approximate: often the nearby place where the internet provider connects (a visitor in Pune may show as a town near Pune), and a VPN shows the VPN's city. The first city seen in a visit is kept.

## The WhatsApp ref

- `VL-` plus 4 characters made from the visitor ID (`refOf()`; letters and digits without I, L, O, U). The same for every visit of that visitor.
- Added at the end of every WhatsApp message started from the site ("Ref VL-7K2Q", `ui.json` → `booking.whatsappRef`), unless it already has one. Browsers that aren't counted (staff signed in) get no ref.
- In the dashboard, **New booking → Website ref** links a booking made over WhatsApp to that visitor. The lookup (`visit_by_ref()`) picks the visit with that ref that tapped WhatsApp, latest first, within the last 90 days.
- About a million codes exist, so two visitors can rarely share one; the preview (visits, where they came from, last seen) helps tell.

## Bookings and their journey

- Website bookings, credit bookings and plan checkouts send their visitor and visit IDs (`journeyFields()`), kept as `visitor_id` / `visit_id` on `bookings` and `plan_orders`. A booking made by the team gets them from the Website ref.
- **A day after** the booking (so paying in the next hours is included), the sweep copies its journey into `journeys` (`journey_of()`): visits before the booking, the first visit's date and the days from it to the booking, where the first visit came from (source, campaign, landing), the visit it was made in (with its events), every step reached, and every source seen before booking.
- The journey is **kept with the booking** after the visits themselves are deleted. Only bookings from the last 89 days are copied (their visits must still exist).

## The daily summary (`site_days`)

The sweep (every 5 minutes, `tidy_insights()`) adds each day up from its visits (`roll_site_day()`): today every time, an earlier day again only when its visits changed since. A day is **closed** once the day after it is over too, and isn't changed again.

| Field | Counts |
|---|---|
| `visitors` | Different visitor IDs with a visit starting that day |
| `new_visitors` | Of those, first visits on that browser |
| `visits`, `views` | Visits, and pages viewed in them |
| `steps` | For each step, how many visitors reached it that day; `looked` = any of the consultations list, a consultation or a booking page |
| `sources`, `landings` | Visits per source and per first page (top 20) |
| `pages` | Views per page (top 20) |
| `services` | Visits that looked at each consultation (its page or booking page) |
| `devices`, `langs`, `cities` | Visits per device, language and city (cities top 20) |

Adding days up over a period counts a person who came on three days three times ("visitor-days"). That's what the v1 Website tab shows today; numbers of different people over a period can only come from `site_visits` (the last 90 days).

## How long it's kept

| What | Kept |
|---|---|
| The visitor ID in the browser | Until 13 months after their last visit |
| Each visit (`site_visits`) | 90 days |
| Daily summaries (`site_days`) | 5 years |
| A booking's journey (`journeys`) | With the booking |

## Checking it yourself

In the Supabase SQL Editor (test project first).

The latest visits, steps by name, in India time:
```sql
select v.started_at at time zone 'Asia/Kolkata' as started, v.landing, v.source, v.city, v.views,
       array(select s.step from journey_steps() s where (v.steps & s.flag) <> 0 order by s.flag) as steps
  from site_visits v
 order by v.last_at desc
 limit 10;
```

One visit's events, and its ref:
```sql
select ref, events from site_visits order by last_at desc limit 1;
```

Every visit of the visitor with a ref:
```sql
select started_at at time zone 'Asia/Kolkata' as started, source, landing, views, steps
  from site_visits
 where visitor = (select visitor from site_visits where ref = 'VL-7K2Q' order by last_at desc limit 1)
 order by started_at;
```

Today's summary (made by the sweep; `select roll_site_day(ist_today());` makes it now):
```sql
select * from site_days where day = ist_today();
```

A booking's journey (a day after it was made):
```sql
select journey from journeys where booking_id = '<booking id>';
```

To test by hand: a **private window**, not signed in, Do Not Track off. Developer tools → Network shows `POST /e` → **204** a few seconds after each page or step.

## Where the code is

| File | What |
|---|---|
| `src/components/common/JourneyTracker.tsx` | Starts tracking in the website's layout; notes each page |
| `src/lib/insights/tracker.ts` | The visitor and visit in `localStorage`, `track()`, sending, the WhatsApp ref on links |
| `src/lib/insights/journey.ts` | Steps, the beacon's format and checks, `refOf()`, `findRef()` (shared with the Worker and the backend) |
| `src/lib/insights/visits.ts` | Pages counted, source, device, language, robots |
| `src/worker/index.ts` | The Cloudflare Worker at `/e` |
| `supabase/functions/_shared/insights/events.ts` | `POST /api/e` |
| `supabase/migrations/20261220090000_insights_tracking.sql` | `site_visits`, `site_days`, `journeys`, `record_visit_events()`, `roll_site_day()`, `journey_of()`, `copy_journeys()`, `visit_by_ref()`, `website_ref()`, `tidy_insights()` |
| Tests | `src/lib/insights/journey.test.ts`, `src/worker/index.test.ts`, `supabase/tests/insights-tracking.test.ts`, `supabase/functions/_shared/insights.test.ts` |
