# Insights Step 2: the Command centre (plan)

Status: **planned 2026-12-16, nothing built.** All decisions below are agreed. Once built, the logic moves into [SKILL.md](SKILL.md) → Insights and [insights-tracking.md](insights-tracking.md), and this page is removed.

Step 2 replaces today's Insights tabs with the "Command centre" agreed on 2026-12-15 (the redesign, v2). The data it needs is already being collected (Step 1, 1.1 and 1.2 are in production).

## Release

Step 2 goes to production **together with** the client email tags and the lasting team mark (built 2026-12-16, live on test): one pull request from `master` into `production`. Insights stays **hidden in production** (`NEXT_PUBLIC_INSIGHTS`) until Step 3 is done too; on test it shows.

## Decisions (all agreed)

1. **Staff test bookings** → **left out of every number, shown apart.** A booking or plan order whose client email is on the team (`admin_emails`; the ledger's `staff`) isn't counted in bookings, money, the journey or averages. One line says "3 test bookings by the team, not counted" and opens the list. Bookings the team make for real clients from the dashboard count as usual.
2. **Charts** → **Apache ECharts** (agreed 2026-12-15; free, Apache-2.0), imported only by the Insights page (dynamic `import()`, only the chart types used, SVG renderer). The website and the rest of the dashboard never load it.
3. **When it's switched on** → Insights stays hidden in production until Steps 2 and 3 are both built (agreed 2026-12-16).
4. **Interested but didn't book** → a signed-in client whose visit **reached a booking page** (`book`, or further: `time`, `details`, `contact`, `pay`, `failed`) in the period, and who **hasn't booked anything since** (no booking or plan order past paying, or waiting, made after that visit). Shows which consultation, how far they got and when, with WhatsApp and email buttons. They drop off the list once they book. Signed-in visits are kept 90 days, so the list covers at most 90 days.
5. **One person, several devices** → **visitors stay one per browser** (as analytics usually counts), and a separate **Signed-in clients** number counts each client once however many devices they used (different accounts in `visit_people` for the period). No browsers are merged (shared family phones).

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
1. ECharts set-up and the chart pieces (lazy, light/dark, phones).
2. The migration: staff tests left out, the new functions, the team getting no money.
3. Pulse and Needs attention.
4. Journey and Interested but didn't book.
5. Website (sources and campaigns).
6. Revenue and Consultations.
7. Payments restyled; old tabs removed; docs moved into SKILL.md and insights-tracking.md.

Then: on test with you, then the production release (above).
