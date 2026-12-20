# Insights tracking: visitors, visits and journeys

How the website counts visitors for the dashboard's Insights, what each number means, and how to check it yourself. The short version for the dashboard is in `docs/dashboard/SKILL.md` → Insights → Tracking; the database side is in `docs/supabase/SKILL.md` → Insights (migrations `20261220090000_insights_tracking.sql` and `20261221090000_utm_tracking.sql`, the link's tags).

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
| **Ref** | The visitor's website code, like `VL-7K2QM8`, added to WhatsApp messages from the site's booking buttons ("Website code: VL-7K2QM8"). |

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
- **Its end** (`last_at`) is when the browser last said anything, including a **leave beacon**: when the page is hidden or closed with nothing new to send, the browser says only when (`l: 1`, no events; not within 5 seconds of another beacon, nor for a visit already over). The backend's `visit_left()` moves `last_at` to now for a visit heard from in the last 35 minutes (at most a day after it started), never starting one. So the last page of a visit has a time: from its view to `last_at`. A leave doesn't keep the visit alive for the next page (only pages and steps do), and it takes them out of Live now at once (`seen_at` cleared).
- **Seen** (`seen_at`, Live now; `20270104090000_live_now.sql`): when the browser last said anything about the visit. Every beacon with pages or steps sets it (a trigger on `site_visits`, `site_visit_seen()`); a leave beacon clears it. While the tab is **open and showing**, the browser also **pings once a minute** (`p: 1`, no events; `ping()` in `tracker.ts`, `PING_MS`; skipped within 50 seconds of another beacon; at once, after 5 seconds, when the tab shows again). A ping goes to `visit_seen()`, which sets only `seen_at`, for a visit with a page or step in the last 30 minutes: it **never moves `last_at`**, so pings don't make a visit longer, don't keep it going past 30 quiet minutes, and don't show in journeys or any number. A hidden tab (switched to WhatsApp, a locked phone) doesn't ping. **Live** = seen in the last 2 minutes.
- **A link with different tags starts a new visit at once**, without waiting 30 minutes: another source, campaign or saved link (`utm_id`) than the visit's. The same link again, another page, or a site sending them without tags carries on the same visit.
- A tab left open and used again later is a new visit. If the only "referrer" is our own site, it keeps the last visit's source and medium rather than counting as `direct` (but not its campaign, content or link).

## Where a visit came from

Read once per page load from the link and the referrer (`arrival()` in `src/lib/insights/visits.ts`), when the first page view is noted. Used when a visit starts.

**The tags read** (all cleaned to lowercase letters, digits, `.`, `-`, `_`: `Diwali Sale 2026!` → `diwali-sale-2026`):

| Tag | Kept as | Up to |
|---|---|---|
| `utm_source` | `source` (with short names merged, below) | 40 characters |
| `utm_medium` | `medium` | 60 |
| `utm_campaign` | `campaign` | 60 |
| `utm_content` | `content`: which exact link (`bio`, `story`, `visiting-card`) | 60 |
| `utm_id` | `link`: a saved link from the dashboard's Marketing page, or an email campaign's (`em-…`) | 40 |

`utm_term` isn't read.

**Short names merged** (only when they're the whole word): `ig`, `insta` → `instagram`; `fb` → `facebook`; `yt` → `youtube`; `wa` → `whatsapp`; `gmb`, `gbp` → `google-business`; `mail`, `newsletter` → `email`. Anything else stays as typed (`insta-story` stays).

**The source**, in this order:
1. **`utm_source`** in the link.
2. Else **the site that sent them**, named when well known: `google`, `search` (Bing, DuckDuckGo, Yahoo, Yandex, Ecosia), `instagram`, `facebook`, `youtube`, `whatsapp`, `x`, `linkedin`, `pinterest`, `telegram`, `ai` (ChatGPT, Perplexity, Gemini, Claude, Copilot); any other site by its name (`astro-blog.com` → `astro-blog`).
3. Else an **ad click ID** in the link: `gclid`, `gbraid` or `wbraid` → `google`; `fbclid` → `meta` (Meta adds it to links out of both Facebook and Instagram).
4. Else **`direct`**: the address typed, a bookmark, or an app that hides where the link was (WhatsApp and Instagram apps often do).

Our own site sending them with nothing in the link isn't a new arrival (null): the visit carries on.

**The medium**: `utm_medium` when the link has it. Otherwise it's worked out:
- `paid` when the link has a Google click ID (whatever the site);
- `search` for google and search; `social` for instagram, facebook, youtube, whatsapp, x, linkedin, pinterest, telegram and meta; `ai`; `email`; `listing` for google-business; `print` for qr;
- `referral` for any other site that sent them;
- empty for `direct`, and for a tagged source it doesn't know (`?utm_source=poster`).

**The home address** (`vidhilikhit.in/`) picks a language and jumps to `/en/` (or `/hi/`, `/mr/`): `languageRedirectScript()` in `src/lib/i18n/redirect-script.ts`. The jump keeps everything after `?` and `#`, and keeps the site that sent them in `sessionStorage` (`vl-jump-referrer`, "" when none) for one page, because the next page's referrer is our own home page. The tracker uses it instead and removes it. The old Wix addresses' 301s (`src/config/redirects.txt`, served as `/_redirects`) keep the link's words already (checked on test).

**The address bar is cleaned** right after reading (`cleanedAddress()`, `history.replaceState`): the `utm_*` words and the click IDs go, so a copied address doesn't pass the visitor's source on to a friend. Everything else stays, including an offer code (`?code=DIWALI`). This happens in browsers that aren't counted too.

`landing` is the visit's first page.

**Tagging links**: bios, posts and ads should carry tags so they aren't counted as `direct`, for example `https://vidhilikhit.in/?utm_source=instagram&utm_medium=social&utm_content=bio`. The dashboard's Marketing page makes and saves such links with their own results. **Campaign emails** tag their links to the website automatically when sent (`utm_source=email&utm_medium=email&utm_campaign=<subject as a word>&utm_id=em-<start of the campaign's ID>`; `emailTags()` in `src/lib/marketing/links.ts`). Links to other sites, links already tagged by hand and the unsubscribe link are left alone.

**Emails to clients** (the welcome, booking, reminder, review request, payment link, "Having trouble paying?", plan, credits and refund emails) tag their links to the website too: `utm_source=email&utm_medium=email&utm_campaign=<which email>`, for example `session-reminder` or `review-request` (`ClientEmailName` in `src/types/marketing.ts`; `clientEmailTags()` in `src/lib/marketing/links.ts`; `render()` in `booking-emails.ts` and `welcomeEmail()`). So Insights shows **Email** as the source and which email brought them back, kept in the daily totals' campaigns for 5 years. Google Meet, WhatsApp and payment gateway links are left alone, and emails to Siddhesh and the team aren't tagged (their links go to the dashboard). A tagged link starts a new visit, like any other.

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
| 131072 | `tool_used` | A free tool gave its result (detail: the tool): a kundli made, a match worked out, a Manglik answer, a Panchang for a date or place the visitor chose (opening on today doesn't count) | browser |
| 262144 | `pdf` | A free tool's PDF downloaded (detail: the tool) | browser |
| 1048576 / 2097152 / 4194304 | `nudged` / `nudge_ask` / `nudge_book` | The corner nudge card slid up / its Ask on WhatsApp was tapped (the visit also says `asked`) / its Book was tapped (detail: the tool; docs/sections/kundli-tool/SKILL.md → Nudges → The corner card) | browser |
| 524288 | `asked` | A free tool's "Ask Siddhesh" link tapped (detail: the tool, Rashifal too; docs/sections/kundli-tool/SKILL.md → Nudges). WhatsApp opens with the result written; what it says is never sent here | browser |

The tools are `kundli`, `milan` (Kundli Milan), `manglik`, `panchang` and `rashifal` (`FREE_TOOLS`; `toolOfPath()` = SQL `tool_of_path()`). `tool_used` and `pdf` are kept only with one of the first four as their detail, `asked` and the card's steps with any of the five; what was typed (names, birth details, places) is never sent. **Rashifal** has no step of its own beyond `tool`: reading a sign's page (`/xx/horoscope/<today|tomorrow|weekly|monthly>/<rashi>/`, `rashiOfPath()` = `rashi_of_path()`) is its "used", read from the pages (`visit_tool_marks()`).

"page" steps come from the pages viewed (`pageSteps()`); "browser" steps are said by the website's flows (`track()`). The list is `JOURNEY_STEPS` in `src/lib/insights/journey.ts` and `journey_steps()` in SQL; a test keeps them the same. **Add a step in both, never renumber one.**

**Reading the number** - take away the biggest step that fits, again and again:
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

- The browser collects events and sends them in one small message: on the next page, **10 seconds** after a step, at 20 events, when the tab is hidden or closed, and straight away on a WhatsApp or phone tap. Hidden or closed with nothing new, it sends a leave beacon instead (When a visit starts and ends). A page view is noted once the page is idle, so tracking never slows a page down.
- So a visit's row appears within seconds and is updated as more arrives.
- On `npm run dev` the browser sends straight to the backend's `/api/e` (no Worker, so no city).

## Who isn't counted

- **Siddhesh and the team**, in any browser they've used the dashboard or their account page in, **after signing out too**. Two marks, both set when the dashboard or account page confirms the role (`rememberStaff()`, `rememberProfile()` in `src/lib/account/me.ts`): the sign-in note (`vl-me`, `staff: true`; `rememberStaff()` makes it from the session if there's none yet, so signing in on the dashboard alone is enough), which goes on signing out, and the lasting team mark (`vl-team` = `1`, `isTeamBrowser()`), which stays. A client signing in on that browser takes the mark away, and it's counted again. A phone or browser where they never sign in is counted like anyone's.
- Browsers with **Do Not Track** on.
- Automated browsers (tests, scrapers: `navigator.webdriver`).
- **Robots** by their user agent (search crawlers, link previews, monitoring tools; `isBot()`), dropped by the Worker and again by the backend.
- Traffic from **data centres** (AWS, Google Cloud, Azure, DigitalOcean…). Cloudflare WARP and iCloud Private Relay are real people and are kept.
- The dashboard itself (tracking runs only in the website's layout), and browsers that block storage.
- **The team's test bookings** (Insights' numbers, from Step 2): a booking, plan or payment whose client email is the team's (`is_team_email()`) is left out of bookings, sessions, money, the journey and the warnings, and counted apart ("3 test bookings by the team, not counted"). Bookings the team make for real clients count as usual.

## City

From Cloudflare, worked out from the network at that moment; the IP address is never passed on or stored. It's city-level and approximate: often the nearby place where the internet provider connects (a visitor in Pune may show as a town near Pune), and a VPN shows the VPN's city. The first city seen in a visit is kept.

## The WhatsApp ref

- `VL-` plus **6 characters** made from the first 30 bits of the visitor ID (`refOf()` = SQL `website_code()`, a test keeps them equal; letters and digits without I, L, O, U). The same for every visit of that visitor. Codes had 4 characters (20 bits) before 2026-12-18 (`20270105090000_website_codes.sql`); an old code is the **first 4 characters of today's**, so one already sent in a WhatsApp message still finds its visitor.
- Added at the end of WhatsApp messages from **booking buttons** only: a consultation's Book button, the booking page's WhatsApp link and a plan's Enquire ("Website code: VL-7K2QM8", `ui.json` → `booking.whatsappRef`). They carry `{...BOOKING_CHAT}` (`data-wa="book"`, `src/lib/insights/journey.ts`), which the tracker reads when the link is tapped.
- Every other WhatsApp message from the site (the floating button, footer, menu, Contact page, the message composer, a booking's status page) ends with just "Source: website" (`booking.whatsappSource`), and so does a booking button's from a browser that isn't counted (staff signed in, Do Not Track). So a general chat that later turns into a booking can't be linked to its visits; its WhatsApp tap still counts in the numbers.
- A booking button's message also says the **offer code** the visit's link brought (`?code=DIWALI`, kept for the visit by `keepLinkedCode()` in `src/lib/offers/link-code.ts`), on the line above: "Offer code: DIWALI" (`booking.whatsappCode`). Booking on WhatsApp has no pay step, so Siddhesh gives the offer price in the chat.
- Nothing is added when the message has its last line already.
- In the dashboard, **New booking → Website ref** links a booking made over WhatsApp to that visitor. The lookup (`visit_by_ref()`) picks the visit with that code (or, for a 4-character code, whose code starts with it) that tapped WhatsApp, latest first, within the last 90 days. `findRef()` reads either length from a pasted message; the field also takes just the 6 (or 4) characters.
- **Codes don't run out and almost never clash:** they come from each browser's random ID, about a billion are possible, and only the visitors of the last 90 days matter. At 300 new visitors a day, two sharing a code is about 1 in 40,000 lookups (with 4 characters it was about 1 in 40). An old 4-character code can still match more than one visitor; the preview (visits, where they came from, last seen) helps tell.

## Bookings and their journey

- Website bookings, credit bookings and plan checkouts send their visitor and visit IDs (`journeyFields()`), kept as `visitor_id` / `visit_id` on `bookings` and `plan_orders`. A booking made by the team gets them from the Website ref.
- **A day after** the booking (so paying in the next hours is included), the sweep copies its journey into `journeys` (`journey_of()`): visits before the booking, the first visit's date and the days from it to the booking, where the first visit came from (source, medium, campaign, content, link, landing), the visit it was made in (with the same and its events), every step reached, every source seen before booking, and `links`: every saved link they came through before booking, the latest last (the Marketing page gives the booking to the last one).
- The journey is **kept with the booking** after the visits themselves are deleted. Only bookings from the last 89 days are copied (their visits must still exist).

## Signed-in visits

A visit made while a **client is signed in** is linked to their account, so their page in the dashboard shows what they looked at (**Website visits**). Migration `20261223090000_signed_in_visits.sql`.

- **What's stored:** one row in `visit_people` per linked visit: the visit's ID and the account's ID, **never the email**. The dashboard looks the name and email up from the profile, so a changed email or a deleted account leaves no copy in the analytics.
- **How it's linked:** after a page view (or signing in on the page), the tracker calls `link_visit(visit)` through supabase-js, once a visit (`linkAccount()` in `tracker.ts`). supabase-js loads **only for signed-in visitors** (the session in `localStorage`, `sessionAccount()` in `src/lib/account/me.ts`); nobody else downloads it. The database takes the account from the session (`auth.uid()`), never from what the browser says, so nobody can put visits under someone else.
- **Rules in the database:** staff are never linked (nor tracked); the first account to link a visit keeps it; an account links at most 30 visits a day; the link can arrive before the visit's first beacon (its own table, joined when read).
- **One person per visit:** signing out, or in as someone else, starts a **new visit** at once (`u` on the stored visit). A family sharing a phone never has one person's browsing under another's name. Visits before signing in aren't linked, except the one they sign in during (the same sitting); a person's journey still shows them with the account when that browser signed in as only that account (A person's journey).
- **Shown:** a client's page → **Website visits** (`ClientVisits`, `client_visits(email)`: owners and the team, the 20 newest): when and how long, where it came from (the saved link's name, else the source), the pages in order, how far it got (`furthestStep()` in `src/lib/insights/client-visits.ts`), and the booking it led to.
- **Kept** 90 days (`tidy_insights()`), like the visits; a deleted account takes its links with it and its visits stay, anonymous. The privacy policy says so (en/hi/mr).
- Few visitors sign in (booking works without an account, and production books over WhatsApp), so it mostly covers existing clients.

## A person's journey

Insights → any visit or person → **Journey** (and a client's page → See their whole journey) shows everything kept about one person, visit by visit. Added in Step 3.2 (`insights_person()`, `20270102090000_insights_tools_people.sql`; the screen: docs/dashboard/SKILL.md → Insights → A person's journey).

- **Who a person is:** the account a visit is linked to (signed in). Else, when its browser's visits were linked to **exactly one** account, that account. Else the browser alone (an anonymous visitor). A browser shared by two signed-in people stays a browser: nothing is guessed.
- **Their visits:** for an account, every visit linked to it on any browser, plus the visits its browsers made while signed out; for a browser, its visits linked to nobody. The newest 100, inside the 90 days visits are kept.
- **Time on each page:** from one page view to the next; the last page runs to the visit's end (`last_at`), which the leave beacon sets (When a visit starts and ends), so every page has a time. Steps sit under the page they were taken on. Only the first 80 events of a visit are kept, and the sheet says so when a visit hit that.
- **Nothing new is stored for it:** it reads `site_visits`, `visit_people` and `profiles`. An anonymous visitor shows only what the visits have (city from Cloudflare, device, pages); a name appears only for a signed-in client. Rules for the timeline (page times, gaps, what they did): `src/lib/insights/person.ts`, tested.
- **Recent visitors** (Journey tab; `insights_recent_visitors()`): each browser once, newest first, with its latest visit (which opens the journey), its visits, pages and furthest step in the period, and the signed-in client when there is one. "On the site now" = seen in the last 2 minutes (`isLive()` on `seenAt`, as Live now).

## Live now

Who's on the website now (`20270104090000_live_now.sql`; the screens: docs/dashboard/SKILL.md → Live). Nothing new about a person is stored for it: only `seen_at` on the visit.

- **Live:** a browser with a visit seen in the last 2 minutes (When a visit starts and ends → Seen), each browser once.
- **`insights_live()`** (owners and the team): how many, today's visitors (the India day), and up to 100 of them, newest arrival first: the page they're on now (the visit's last page view; its landing page before any) and since when, pages seen, steps reached, where they came from (the saved link's name, else the source), device, city, new or returning, and the signed-in client. **`insights_live_count()`**: just how many (the menu's badge).
- **Recent visitors** (`insights_recent_visitors()`): also signed-in clients only (`p_signed`) and a search (`p_search`): the signed-in client's name or email, or the website code ("VL-7K2QM8", "7k2qm8", or an older 4-character one); each row says when it was last seen.
- **Seeing yourself:** staff browsers aren't tracked (Who isn't counted), so with the dashboard signed in you won't see yourself. To try it: a private window or a phone that isn't signed in; it shows within a minute, and drops off at once when the window closes (or within 2 minutes if it can't say so).
- **No push** for Live now (decided 2026-12-17): it's something to look at, not an alert. A client close to booking shows as **Close to booking** on Live; the urgent pushes stay as they are (docs/dashboard/SKILL.md → Urgent pushes).
- **Cost:** a ping is one Worker request and one `api` call; at 500 visitors a day staying 3 minutes, about 45,000 calls a month, under a tenth of the free 500,000. The dashboard reads with ordinary calls (no Realtime connection).

## The daily summary (`site_days`)

The sweep (every 5 minutes, `tidy_insights()`) adds each day up from its visits (`roll_site_day()`): today every time, an earlier day again only when its visits changed since. A day is **closed** once the day after it is over too, and isn't changed again.

| Field | Counts |
|---|---|
| `visitors` | Different visitor IDs with a visit starting that day |
| `new_visitors` | Of those, first visits on that browser |
| `visits`, `views` | Visits, and pages viewed in them |
| `steps` | For each step, how many visitors reached it that day; `looked` = any of the consultations list, a consultation or a booking page |
| `sources`, `landings` | Visits per source and per first page (top 20) |
| `campaigns` | Visits per campaign (top 20; visits without one aren't counted), so campaigns stay for 5 years |
| `mediums` | Visits per medium (top 20; `none` for visits without one, mostly direct) |
| `pages` | Views per page (top 20) |
| `services` | Visits that looked at each consultation (its page or booking page) |
| `devices`, `langs`, `cities` | Visits per device, language and city (cities top 20) |
| `tools` | For each free tool, visitors who opened it, got a result (Rashifal: read a sign), downloaded the PDF and tapped Ask Siddhesh: `{ "kundli": { "opened", "used", "pdf", "asked" } }`. Asked is counted from `20270108090000_tool_nudges.sql` (December 2026); `card: { seen, asked, book }` (the corner card) from `20270109090000_nudge_card.sql`. Results and PDFs are counted from Insights Step 3.2 (December 2026); the days still kept visit by visit were filled in when it went out |
| `rashis` | Visitors who read each Rashifal sign, by period: `{ "weekly|mesh": 4 }` |

Adding days up over a period counts a person who came on three days three times ("visitor-days"). Numbers of different people over a period can only come from `site_visits` (the last 90 days), so Insights uses the daily totals only for periods that start earlier, and says so.

## Where Insights' numbers come from

Which store each part of the dashboard's Insights reads (docs/dashboard/SKILL.md → Insights has the screens; docs/supabase/SKILL.md the functions):

| Numbers | From | Notes |
|---|---|---|
| Visitors, visits, the journey's steps, sources and campaigns, signed-in clients, interested but didn't book | `site_visits` and `visit_people` | Exact, per visit, for periods inside the last 90 days. A visitor is one browser; a signed-in client is one account, however many devices. |
| The same, for a period starting more than 90 days ago | `site_days` | Shown as "daily totals": visitors are visitor-days, content (`utm_content`) isn't kept, the journey has no Flow and steps don't open. |
| Where a booking came from | The visit it was made in, else its copied journey (`journeys`), else `bookings.source` | Kept with the booking for good, so bookings by source work for any period. Bookings with none (added by the team, WhatsApp without a website code) are counted apart, not from the website. |
| Money (Pulse, On pace for, Revenue, money by source and consultation) | `money_ledger` | Cash basis: by the day money moved (online on the day charged, direct on the day booked, plans on the day bought, refunds on the day given). |
| Bookings, sessions, consultations, how booked | `bookings` | A booking counts once it went through (waiting, confirmed, done or no-show); a session is held once done, or confirmed and over. |
| Free tools (opened, got a result, PDF, asked, booked), Rashifal's signs, Follow up | `site_visits` (events), then `site_days.tools` / `rashis` | Booked and Follow up only inside the last 90 days. Results and PDFs from Step 3.2 (December 2026); older days have only "opened". |
| A person's journey, Recent visitors | `site_visits` and `visit_people` | The last 90 days only. |
| Live now, the menu's badge | `site_visits.seen_at` | Seen in the last 2 minutes. |
| Payment problems | `payment_failures` (13 months), then `payment_failure_months` | Each try once; the failure rate is failed tries over failed tries and payments that went through. |

Everywhere, the team's own tests (an email on the team, `is_team_email()`) are left out and counted apart; bookings the team make for real clients count as usual. Each tab is one database call that adds up and returns a few KB, never the rows; the rows behind a number come a page at a time when it's tapped.

## How long it's kept

| What | Kept |
|---|---|
| The visitor ID in the browser | Until 13 months after their last visit |
| Each visit (`site_visits`) | 90 days |
| Daily summaries (`site_days`) | 5 years |
| A booking's journey (`journeys`) | With the booking |
| A visit's link to a signed-in account (`visit_people`) | 90 days, or until the account is deleted |

## Checking it yourself

In the Supabase SQL Editor (test project first). **Ready-made report:** [insights-queries.sql](insights-queries.sql), commented queries to paste and run one at a time: bookings and clients (works on production today), visitors today and now, day by day, sources, campaigns, saved links, pages, consultations, the journey's steps, devices and cities, times, a Website code's visits, bookings' first source, money, payment problems, signed-in clients. `supabase/tests/insights-queries.test.ts` runs every one on the migrated database.

The latest visits, steps by name, in India time:
```sql
select v.started_at at time zone 'Asia/Kolkata' as started, v.landing, v.source, v.city, v.views,
       array(select s.step from journey_steps() s where (v.steps & s.flag) <> 0 order by s.flag) as steps
  from site_visits v
 order by v.last_at desc
 limit 10;
```

The latest visits with their link's tags:
```sql
select started_at at time zone 'Asia/Kolkata' as started, source, medium, campaign, content, link, landing
  from site_visits
 order by last_at desc
 limit 10;
```

To check the tags end to end: open `<test site>/?utm_source=Insta&utm_medium=social&utm_campaign=Diwali 2026&utm_content=bio` in a private window. The address bar should land on `/en/` without the tags, and the latest row should read `instagram | social | diwali-2026 | bio | /en/`.

One visit's events, and its ref:
```sql
select ref, events from site_visits order by last_at desc limit 1;
```

Every visit of the visitor with a ref:
```sql
select started_at at time zone 'Asia/Kolkata' as started, source, landing, views, steps
  from site_visits
 where visitor = (select visitor from site_visits where ref = 'VL-7K2QM8' order by last_at desc limit 1)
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

To test by hand: a **private window**, not signed in, Do Not Track off. Developer tools → Network shows `POST /e` → **204** a few seconds after each page or step, and a ping (`{"p":1,…}`) once a minute while the tab shows. The dashboard's Live page shows the window within a minute; closing it takes it off at the next refresh; signed in as a client, the row shows their name.

## Where the code is

| File | What |
|---|---|
| `src/components/common/JourneyTracker.tsx` | Starts tracking in the website's layout; notes each page |
| `src/lib/insights/tracker.ts` | The visitor and visit in `localStorage`, reading the link and cleaning the address bar (`readLanding()`), a new visit for a different tagged link, `track()`, sending, the last lines on WhatsApp links (`withWebsiteRef()`: the offer code and website code for booking buttons, else "Source: website") |
| `src/lib/insights/journey.ts` | Steps, the beacon's format and checks, `refOf()`, `findRef()` (shared with the Worker and the backend) |
| `src/lib/insights/visits.ts` | Pages counted, where a visit came from (`arrival()`: tags, short names, click IDs, medium), cleaning the address (`cleanedAddress()`), device, language, robots |
| `src/lib/i18n/redirect-script.ts` | The home address's jump, keeping the link's words and the site that sent them |
| `src/lib/marketing/links.ts` | Adding tags to a link (`taggedLink()`), an email campaign's tags (`emailTags()`), an email to a client's tags (`clientEmailTags()`) |
| `src/lib/offers/link-code.ts` | The offer code a link brought, kept for the visit |
| `src/lib/account/me.ts` | `sessionAccount()`: the signed-in account this browser holds (which visit is whose); the staff note and the lasting team mark (`isTeamBrowser()`) that keep the team's browsers out |
| `src/lib/insights/client-visits.ts` | Reading a client's signed-in visits: pages in order, the furthest step, where it came from, source names |
| `src/components/dashboard/clients/ClientVisits.tsx` | The client page's Website visits |
| `src/lib/insights/person.ts`, `src/components/dashboard/insights/person/PersonJourney.tsx` | A person's journey: the timeline's rules, the sheet, its provider and Journey button |
| `src/lib/insights/tools.ts`, `src/components/dashboard/insights/website/ToolsCard.tsx` | The Free tools card's rows, Rashifal's signs, the takeaway |
| `supabase/migrations/20270105090000_website_codes.sql` | 6-character website codes: `website_code()`, existing visits' codes, `visit_by_ref()` / `website_ref()` taking both lengths |
| `supabase/migrations/20270104090000_live_now.sql` | Live now: `seen_at` and its trigger, `visit_seen()`, `visit_left()` clearing it, `insights_live()`, `insights_live_count()`, Recent visitors' search |
| `supabase/migrations/20270102090000_insights_tools_people.sql`, `20270103090000_insights_tool_visits.sql` | Step 3.2: `tool_used` / `pdf`, `visit_left()`, `site_days.tools` / `rashis`, `insights_tools()`, `insights_tool_people()`, `insights_tool_visits()`, `insights_person()`, `insights_recent_visitors()` |
| `supabase/migrations/20270109090000_nudge_card.sql` | The corner nudge card: `nudged`, `nudge_ask`, `nudge_book` in the same functions, `tools.<tool>.card`, `card` in `tool_counts()` (with `booked` after seeing it while visits are kept), `insights_tool_visits('card')` (tests `supabase/tests/nudge-card.test.ts`) |
| `supabase/migrations/20270108090000_tool_nudges.sql` | The free tools' nudges: `asked` in `journey_steps()` / `journey_extra_mask()`, `visit_tool_marks()`, `roll_site_day()`'s `tools`, `tool_counts()` and `insights_tool_visits('asked')` (tests `supabase/tests/tool-nudges.test.ts`) |
| `src/worker/index.ts` | The Cloudflare Worker at `/e` |
| `supabase/functions/_shared/insights/events.ts` | `POST /api/e` |
| `supabase/migrations/20261220090000_insights_tracking.sql` | `site_visits`, `site_days`, `journeys`, `record_visit_events()`, `roll_site_day()`, `journey_of()`, `copy_journeys()`, `visit_by_ref()`, `website_ref()`, `tidy_insights()` |
| `supabase/migrations/20261221090000_utm_tracking.sql` | `site_visits.medium` / `content` / `link`, `site_days.campaigns` / `mediums`, and the new `record_visit_events()`, `roll_site_day()`, `journey_of()` |
| `supabase/migrations/20261223090000_signed_in_visits.sql` | `visit_people`, `link_visit()`, `client_visits()`, and `tidy_insights()` deleting old links |
| `supabase/functions/_shared/marketing/marketing-email.ts` | Campaign emails tag their links to the website |
| `supabase/functions/_shared/emails/booking-emails.ts`, `welcome-email.ts` | Emails to clients tag their links to the website with which email they are |
| `docs/dashboard/insights-queries.sql` | The SQL Editor report |
| Tests | `src/lib/insights/journey.test.ts`, `src/lib/insights/insights-rules.test.ts`, `src/lib/insights/tracker.test.ts`, `src/lib/i18n/redirect-script.test.ts`, `src/lib/marketing/links.test.ts`, `src/worker/index.test.ts`, `src/lib/insights/client-visits.test.ts`, `supabase/tests/insights-tracking.test.ts`, `supabase/tests/utm-tracking.test.ts`, `supabase/tests/signed-in-visits.test.ts`, `supabase/tests/insights-queries.test.ts`, `supabase/functions/_shared/insights.test.ts`, `supabase/functions/_shared/marketing/marketing.test.ts`, `src/lib/insights/person.test.ts`, `src/lib/insights/tools.test.ts`, `supabase/tests/insights-tools-people.test.ts`, `supabase/tests/live-now.test.ts`, `supabase/tests/website-codes.test.ts` |
