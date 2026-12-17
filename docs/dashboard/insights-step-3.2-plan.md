# Insights Step 3.2: free tools, Rashifal and each person's journey

Status: planned 2026-12-17, decisions agreed. **Part 1 (tracking and data) built** 2026-12-17: migration `20270102090000_insights_tools_people.sql`, pushed to test 2026-12-17. The leave time needed no new column: a leave beacon moves `site_visits.last_at` (`visit_left()`). **Part 2 (Free tools card) built** 2026-12-17, with a second migration `20270103090000_insights_tool_visits.sql` (a tool's step opens its visits; Other ways in counts results and PDFs; not pushed yet). Comes before **Live now**
([signed-in-and-live-plan.md](signed-in-and-live-plan.md) → B), which reuses its leave time.
When it's built, its rules move into [SKILL.md](SKILL.md) → Insights and
[insights-tracking.md](insights-tracking.md), and this file is removed (as Steps 2–3.1's were).

Insights (Steps 1–3.1) is in production (v1.3.0). Siddhesh asked (2026-12-17): how many people
use the free tools and download the PDF, and to click on someone and see their journey, page by
page, with how long everything took.

## What's there today

- **Free tools:** a visit to any tool page (Kundli, Milan, Manglik, Panchang, Rashifal) is one
  `tool` step, all tools together. Journey → Other ways in shows "free tools" and how many of
  those visits booked. Whether someone got a result, or downloaded the PDF, isn't recorded.
- **Journeys:** each visit keeps its first 80 pages and steps in order, each with its time from
  the visit's start (`site_visits.events`, 90 days). The same browser keeps its anonymous visitor
  ID for 13 months; a signed-in client's visits are linked to their account. Only the client's
  page shows a visit's pages (signed-in clients, Website visits). In Insights, a visit row shows
  its landing page, device, city and page count, and doesn't open.
- **Time on a page** is known for every page but the last of a visit: nothing says when they
  left.

## Decisions (2026-12-17)

1. **Free tools, per tool:** a small funnel for each tool: **opened → got a result → downloaded
   the PDF → booked**.
   **Rashifal too** (asked 2026-12-17): **opened → read a sign → booked** (it has no PDF), plus
   which signs and periods are read most.
2. **A person's journey shows all their visits:** every visit by that browser, or by that
   account when signed in, as one timeline, with a summary on top.
3. **Opened from everywhere:** every visit row in Insights' lists, the client's page, and a new
   **Recent visitors** list on the Journey tab. It opens as a side sheet.
4. **Note when they leave:** the beacon that already goes when the page hides also says when, so
   every page gets a time and each visit a real length. No extra requests.
5. **Follow up with tool users:** the Free tools card lists **signed-in clients** who used a
   tool, downloaded a PDF or read their Rashifal and haven't booked since, with WhatsApp and email ready. "Interested,
   didn't book" stays about the booking pages.

## Tracking (the website)

- Two new steps, said by the tools (`track()`), with the tool as their detail:
  - **`tool_used`**: they got a result: a kundli made, a match worked out, a Manglik answer, a
    Panchang for a date or place they chose (Panchang's first view of today doesn't count).
  - **`pdf`**: the PDF downloaded (`usePdfDownload`, after the file is made).
  - **Rashifal** needs no new step: it's read from the pages. Opening `/horoscope/` (or any
    Rashifal page) is "opened"; a sign's page (`/horoscope/<period>/<rashi>/`) is "read a sign",
    with the period and sign as its detail. It has no PDF.
- **What they typed is never sent:** no names, birth dates, times or places. Only which tool,
  and that it happened.
- **Leaving:** the hide beacon carries the time since the visit started; the visit keeps the
  latest (`left_ms`). A visit's length runs to it; the last page's time is up to it.
- Staff, Do Not Track and test browsers stay untracked, as today.

## Data (a new migration)

- `journey_steps()` and `JOURNEY_STEPS` get `tool_used` and `pdf` (a test keeps them equal).
- `site_visits.left_ms`, taken by `record_visit_events()` (the largest one heard).
- The daily totals (`site_days`) keep a `tools` map: for each tool, visitors who opened, used and
  downloaded (for Rashifal, opened and read a sign), and a `rashis` map: visitors per period and
  sign (`today|mesh`). Older periods read these. The new numbers start on the release day; days before
  only have "opened" (from the pages).
- `insights_tools(from, to)`: each tool's funnel (opened, used, PDF, and visitors who booked in
  the same visit or a later one within the period), Rashifal's (opened, read a sign, booked) with
  its signs and periods, the period before, and the follow-up list's first rows.
- `insights_person(visitor or account)`: the summary and every visit of the last 90 days, newest
  first, each with its source, saved link, landing, device, city, length, events with their
  times, how far it got and the booking it led to.
- `insights_recent_visitors(from, to, chips, page)`: one row per person, newest first, paged like
  the other lists (the chips narrow it).
- All for owners and the team (no money), like the other Insights functions. PGlite tests.

## The Free tools card (Insights → Website)

- One row per tool: four steps as a slim funnel bar in the phase colours, each with its count and
  the share that came on ("62% got a result · 18% downloaded · 3 booked"), and the period before
  as a ghost mark.
- **Rashifal's row:** opened → read a sign → booked (no PDF step), and under it the **most read
  signs** (12 small bars, the top one named: "Mesh is read most · 31%") with **Today, Tomorrow,
  Weekly, Monthly** as a switch, so Siddhesh sees what people come back for.
- Tapping a step opens those visits (and from there, each person's journey).
- Under it, **Follow up**: signed-in clients who used a tool, downloaded a PDF or read their
  Rashifal and haven't booked since, the five latest with the tool and when, WhatsApp and email ready, and See all.
- Journey → Other ways in keeps its free tools line, now with used and PDF.

## A person's journey (the side sheet)

- **On top:** who (the client's name when signed in, else "A visitor from Pune"), first seen,
  visits, pages, total time, where they first came from, device, new or returning, and what they
  did (booked, downloaded a Kundli PDF, tapped WhatsApp…), as chips.
- **The timeline:** one block per visit, newest first, with a gap line between visits ("2 days
  later"):
  - where it came from (the saved link's name, else the source) and when
  - each page in order with its time ("Kundli · 2 min 10 s")
  - steps as marks on the line in their phase's colour: a time chosen, details, pay, booked; tool
    used and PDF with the tool's name; a Rashifal read with its sign and period ("Mesh · Weekly"); WhatsApp and call taps; codes typed
  - how far it got, and the booking it led to (opens the booking)
- A visit with more than 80 events says "and N more" (only the first 80 are kept).
- Signed-in: "Open client" goes to their page. Anonymous: nothing that identifies them beyond the
  city Cloudflare gives.

## Where it opens

- Every visit row in Insights' lists: the Path's steps, the Flow, the free tools, Other ways in,
  Website's lists of visits, Interested.
- The client's page → Website visits: each visit opens the journey.
- **Recent visitors** (Journey tab, below the Path): the latest people with the page count, how
  far they got and when, See all. The chips apply.

## Parts (in order)

1. **Tracking and data:** `tool_used`, `pdf` and the leave time in the tracker and the tools; the
   migration (steps, `left_ms`, `tools` in `site_days`, the three functions) and its tests.
2. **The Free tools card** with Follow up, and Other ways in updated.
3. **The journey sheet** (`insights_person`), opened from every visit row and the client's page.
4. **Recent visitors** on the Journey tab.
5. **Clean up:** docs and skills (dashboard, insights-tracking, astro-engine for the tools'
   `track()` calls), the privacy page if its wording needs it, remove this file.

Each migration is pushed to test only with the user's go-ahead. The release is one pull request
into `production`.

## Testing

- **Unit:** the tools' steps (a result, a PDF, Panchang's first view not counted), Rashifal's
  opened and read-a-sign from its pages (sign and period kept), the leave time
  kept and never sent from staff browsers, page times from the events, the timeline's blocks and
  gaps, the funnel rows.
- **Database (PGlite):** `left_ms` keeps the largest; the daily `tools` map; `insights_tools`
  counts (booked later in the period counts), Rashifal's signs and periods; `insights_person` by visitor and by account; the
  team can read them, clients can't.
- **On test:** in a private window, open the Kundli tool, make a kundli and download the PDF,
  then open Rashifal → Mesh → Weekly; in Insights → Website the Kundli and Rashifal rows count them, and Recent visitors opens that journey with the
  tool used and PDF marked and a time on every page.
