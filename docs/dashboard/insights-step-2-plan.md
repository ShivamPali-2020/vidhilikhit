# Insights Step 2: the Command centre (plan)

Status: **planned 2026-12-16 (data and look), being built.** All decisions below are agreed. Once built, the logic moves into [SKILL.md](SKILL.md) → Insights and [insights-tracking.md](insights-tracking.md), and this page is removed.

Step 2 replaces today's Insights tabs with the "Command centre" agreed on 2026-12-15 (the redesign, v2). The data it needs is already being collected (Step 1, 1.1 and 1.2 are in production).

## Release

Step 2 goes to production **together with** the client email tags and the lasting team mark (built 2026-12-16, live on test): one pull request from `master` into `production`. Insights stays **hidden in production** (`NEXT_PUBLIC_INSIGHTS`) until Step 3 is done too; on test it shows.

## Decisions (all agreed)

1. **Staff test bookings** → **left out of every number, shown apart.** A booking or plan order whose client email is on the team (`admin_emails`; the ledger's `staff`) isn't counted in bookings, money, the journey or averages. One line says "3 test bookings by the team, not counted" and opens the list. Bookings the team make for real clients from the dashboard count as usual.
2. **Charts** → **Apache ECharts** (agreed 2026-12-15; free, Apache-2.0), imported only by the Insights page (dynamic `import()`, only the chart types used, SVG renderer). The website and the rest of the dashboard never load it.
3. **When it's switched on** → Insights stays hidden in production until Steps 2 and 3 are both built (agreed 2026-12-16).
4. **Interested but didn't book** → a signed-in client whose visit **reached a booking page** (`book`, or further: `time`, `details`, `contact`, `pay`, `failed`) in the period, and who **hasn't booked anything since** (no booking or plan order past paying, or waiting, made after that visit). Shows which consultation, how far they got and when, with WhatsApp and email buttons. They drop off the list once they book. Signed-in visits are kept 90 days, so the list covers at most 90 days.
5. **One person, several devices** → **visitors stay one per browser** (as analytics usually counts), and a separate **Signed-in clients** number counts each client once however many devices they used (different accounts in `visit_people` for the period). No browsers are merged (shared family phones).

### The look (agreed 2026-12-16)

The brief: **very creative, user friendly, informative and responsive**. It builds on the Marketing page's style (cards, gentle motion, phone first).

6. **Plain words** → a 2–3 line **summary** under the Pulse numbers ("A strong month so far: 12 bookings, 30% more than last month. Instagram brought 5 of them. 2 requests have waited over a day.") and one **takeaway** line under each main chart ("Most people stop at choosing a time (42%)."). The sentences come from fixed rules in `src/lib/insights/` (tested), never AI. Each one says only what the numbers on screen show, and nothing is said when there's too little data.
7. **Journey funnel** → **Path** on every screen: vertical steps with bars, "N left here" between them, and the biggest drop marked. On computers a **Flow** switch adds a Sankey from sources into how far the visits got (looked around, booking page, WhatsApp, paid). Tapping a step opens its visits; the source and device chips re-shape both views.
8. **Money goal** → an **optional monthly goal**, owners only. "Set a goal" sits on the On pace bar. One amount is kept for later months until it's changed. Past months say whether the goal was reached, and the bar turns gold when it is. The team never sees it (an owners-only table, `money_goals`).
9. **Pulse on phones** → **hero + grid**: Money in (owners) or Bookings (team) runs full width with its trend line, and the rest sit in a 2-column grid. On computers, one row.
10. **Needs attention** → **to-dos** (requests waiting over 24 hours, refunds owed, interested people) stay until they're handled. **Warnings** (payment failures above usual, visitors below usual, a source gone quiet) have **Got it**, which hides that warning for 7 days **in that browser** (`localStorage` → `vl-insights-seen`, no database). A warning comes back sooner if it gets worse.
11. **Revenue's main chart** → **Race**: the running total for this period against the period before ("₹4,200 ahead of last month on this day"), with a switch to **Each day** (stacked bars for online, direct and plans; refunds hang below). Below it comes the **waterfall**: list price → our offers → gateways' own offers → refunds → net. Gateway fees aren't recorded, so they aren't shown. Then money by consultation, gateway, method and offer.
12. **Extras (all four)**:
    - **Year at a glance**, in Consultations: a calendar of the last 12 months, with each day shaded by bookings (money for owners). Tapping a day opens its bookings.
    - **Ghost line**: the period before, dotted, on every chart over time.
    - **Best-ever badges**: "Best month ever" on bookings or money, "Busiest day ever" on visitors. A short sparkle shows, except when the device asks for reduced motion.
    - **Download CSV** on every list a number opens. The file is made in the browser, and the money columns are for owners only.

### How it looks

On a computer:

```
Insights                                        [This month ▾] vs the same days last month   ⟳
┌─ indigo band, mandala faint behind ───────────────────────────────────────────────────────┐
│ Money in        Bookings      Sessions held   Visitors        Signed-in     Visit→booking  │
│ ₹42,300 ▲18%    24 ▲20%       19 ▲6%          1,240 ▼4%       86            1.9%           │
│ ▁▂▃▅▆█ ✦Best    ▁▃▄▆█         ▂▃▃▅▆           ▅▆▅▄▃▄                                       │
│ On pace for ₹58,000  ████████████▓▓▓▓░░░░│ goal ₹60,000 ✎    ₹2,000 short, 12 days left     │
│ "A strong month so far: 24 bookings, 20% more than last month. Instagram brought 5."      │
└───────────────────────────────────────────────────────────────────────────────────────────┘
Needs attention
┃ 2 requests waiting over a day   ┃ Payment failures 3× usual    ┃ 4 interested, didn't book
┃ Oldest: 31 hours  [Open]        ┃ 9 this week vs ~3  [Got it]  ┃ Last 7 days  [See them]
3 test bookings by the team, not counted ›
[Journey] [Website] [Revenue] [Consultations] [Payments] [Clients] [Plans & offers]
┌ main chart (interactive, ghost line) ───────────────┐ ┌ card ──────────┐
│                                                     │ │                │
└─────────────────────────────────────────────────────┘ └────────────────┘
  Takeaway: Most people stop at choosing a time (42%).
┌ card ──────────────┐ ┌ card ──────────────┐ ┌ card ──────────────┐
```

On a phone: the period is one "This month ▾" button (a sheet with the periods and custom dates), the Pulse is hero + grid, Needs attention swipes sideways, the tabs are a sticky pill bar that scrolls sideways, and every card is full width.

### The feel

- **Period bar** sticks under the header while scrolling.
- **Pulse** is a fixed indigo band (`brand.indigo`) in both themes, with gold numbers (`brand.gold`), ivory labels and the logo's mandala faint behind it, turning slowly (`motion-safe`). Numbers count up once. The trend lines are small hand-drawn SVG, so the band paints before the chart library loads.
- **Needs attention** cards have a rose edge (act now) or amber (keep an eye on it), an icon, what's off, compared with what, and one action. When nothing's off, a calm "All clear" card shows.
- **Each tab is a chapter**: one main chart, its takeaway, then 2–3 cards.
- **Every number opens its list** in the `Sheet` (from the right on computers, the bottom on phones), with Download CSV.
- **Loading** shows placeholders shaped like the content (`motion-safe:animate-pulse`), not "Loading…". Each section retries on its own. Empty sections say what will show there.
- **Charts** (ECharts, lazy, SVG renderer):
  - Colours come from the theme's CSS variables and are re-read when the theme changes.
  - They resize with their box.
  - On phones, tooltips open on tap and legends sit under the chart.
  - Each has an `aria-label` and a hidden table for screen readers.
- **Tables** become cards under `sm`.
- **Numbers** use tabular figures and Indian grouping. Money is short in charts (₹42.3k) and full in lists.

## The page, top to bottom

The period picker stays as it is (This month, Last month, Last 90 days, This year, Last 12 months, Custom; compared with the period before).

### Pulse (always at the top)

An indigo band with big gold numbers, each with a small trend line and the change from the period before:
- Visitors, and signed-in clients
- Bookings that went through
- Sessions held
- Money in (owners only)
- Visit → booking rate

**On pace for** (owners, This month only): money received so far, plus confirmed sessions later this month not paid yet, plus the past 8 weeks' daily average for the days left (only once 8 weeks of data exist). Each part opens its list.

### Needs attention (always at the top, when there's something)

Short cards, each saying what's off, compared with what and what to do, and opening the list behind it. Each needs a minimum amount of data so a quiet week doesn't raise false alarms. First set:
- Payment failures in the last 7 days well above the past 8 weeks' usual (at least 3 failures).
- Requests waiting for confirmation more than 24 hours.
- Visitors this week well below the past 8 weeks' usual.
- A source that usually brings bookings has brought none for 2 weeks.
- People interested but didn't book in the last 7 days.
- Refunds still owed (manual refunds).

### Tabs

| Tab | What it shows |
|---|---|
| **Journey** | The funnel per visit: visit → consultations → a consultation → booking page → time → details → pay → paid, with where people drop off and how many; WhatsApp chats and calls; by source and device; free tools that led to a booking. **Interested but didn't book** list. |
| **Website** | Where visitors came from: channel → source → campaign → content, each row with visitors, chats, bookings and money (money from the bookings' journeys). Campaigns with first and last day seen (emails show by name, e.g. `session-reminder`). Pages, devices, languages, cities. Signed-in clients. |
| **Revenue** (owners) | By the day money came in (`money_ledger`): online, direct, plans and credits, refunds; by consultation, gateway, method and offer; what offers and gateways took off. |
| **Consultations** | Per consultation: bookings, what it really earns (amount paid after offers less refunds; credit bookings at the plan's price per credit, marked "via plan"; free ones counted, left out of the average), "Earned by sessions" (by session date). How booked (website, WhatsApp, free, credit, team), busiest days and hours, days booked ahead, hours to confirm. |
| **Payments** | Today's Payment problems tab, restyled (failure rate by gateway and method, reasons, recovered or lost, who had trouble paying, Send reminder, WhatsApp). |
| **Clients**, **Plans & offers** | Unchanged until Step 3. |

Today's **Overview**, **Bookings** and **Money** tabs go: their numbers move into Pulse, Consultations and Revenue.

**Every number opens the list it counts** (bookings, ledger lines, visits) in a side panel, so Siddhesh can check it. The team sees everything except money (enforced in the database, as now).

## Where the numbers come from

- **Journey and Website, last 90 days**: per visit (`site_visits`, `visit_people`), exact. **Older periods**: the daily totals (`site_days`), shown as "daily totals" (a visitor seen on two days counts twice there; content isn't kept).
- **Bookings and money by source**: the journey copied onto each booking (`journeys`, `bookings.source`), kept for good.
- **Money**: `money_ledger` only, by the day money came in.
- **One database call per tab**, aggregates only (a few KB), as now: new `insights_pulse`, `insights_attention`, `insights_journey`, `insights_interested`, `insights_sources`, `insights_consultations`, and a drill-down `insights_rows`; `insights_money` and `insights_payments` reused. All leave out staff test bookings and give the count apart.

## Build order

Each part with its tests (PGlite for the database, Vitest for the rest) and docs:
1. ECharts set-up and the pieces: `Chart` (lazy, theme colours, resizing, Show as table, ghost line), the SVG trend line, loading placeholders, the part-to-whole bar, the drill-down sheet with Download CSV. **Done 2026-12-16** (`insights/kit/`, chart colours in `themeConfig.chart`). The summary and takeaway sentences come with each part, since they read that part's numbers.
2. The migration: staff tests left out, the new functions, best-ever numbers, `money_goals`, the team getting no money. **Pulse, Needs attention, interested and the lists done 2026-12-16** (`20261225090000_insights_command_centre.sql`, 20 PGlite tests). It was pushed to test on 2026-12-16, so later parts add new files (Journey: `20261226090000_insights_journey.sql`; Website: `20261227090000_insights_website.sql`; Revenue and Consultations: `20261228090000_insights_revenue_consultations.sql`). "On pace for"'s middle part is **payment links the team sent that aren't paid yet**: the system has no confirmed-but-unpaid booking, since online bookings pay first and WhatsApp bookings are recorded as paid.
3. Pulse (hero + grid, On pace with the goal, summary, badges) and Needs attention (Got it). **Done 2026-12-16** (`insights/command/`: the sticky period bar, Pulse, On pace for, Needs attention and every number's list with Download CSV, above the old tabs until part 7; rules in `src/lib/insights/pulse.ts` and `rows-csv.ts`, tested). Needs the migration on test to show anything.
4. Journey (Path + Flow) and Interested but didn't book. **Done 2026-12-16** (`insights/journey/`, the first tab; `20261226090000_insights_journey.sql`, 10 PGlite tests; the biggest drop leaves out the first step, since many visits come for the home page, an article or a free tool).
5. Website (sources and campaigns). **Done 2026-12-16** (`insights/website/`, the second tab; `20261227090000_insights_website.sql`, 9 PGlite tests; rules in `src/lib/insights/website.ts`, 15 tests). The old Website tab is gone. Visits are counted per visit (not visitors: those can't be added up across rows); a booking counts under the visit it was made in.
6. Revenue (Race / Each day, waterfall) and Consultations (Year at a glance, busy-hours heatmap). **Done 2026-12-16** (`insights/revenue/` and `insights/consultations/`, the third and fourth tabs; `20261228090000_insights_revenue_consultations.sql`, 8 PGlite tests; rules in `src/lib/insights/revenue.ts` and `consultations.ts`, 10 tests). The busy hours use the hand-drawn `Heatmap` (clearer on phones than an ECharts grid); its day names still come from the old Bookings words, which part 7 moves.
7. Payments restyled; old tabs removed; docs moved into SKILL.md and insights-tracking.md.

Then: on test with you, then the production release (above).
