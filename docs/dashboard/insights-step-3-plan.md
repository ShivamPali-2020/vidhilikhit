# Insights Step 3: Clients, Offers & plans, then switch on

Status: planned 2026-12-17, decisions agreed, being built. Parts 1–2 (Clients) built 2026-12-17: migration `20261230090000_insights_clients.sql`, pushed to test 2026-12-17. Parts 3–4 (Offers & plans) built 2026-12-17: migration `20261231090000_insights_offers_plans.sql` (replaces `insights_plans()` rather than adding a new name), not yet pushed to test. When it's built, its rules move into
[SKILL.md](SKILL.md) → Insights and this file is removed (as Step 2's was).

Step 2 (the "Command centre": Pulse, Needs attention, Journey, Website, Revenue,
Consultations, Payments) is in production with Insights switched off. Step 3 redoes the last
two old-style tabs, then switches Insights on. The Monday-morning email to owners and the
urgent app push come after, as **Step 3.1**.

## Decisions (2026-12-17)

1. **Scope:** the two tabs first, then switch Insights on. Email and push follow as Step 3.1.
2. **Clients are grouped by life stage** (below), each with its count and change, opening its list.
3. **Cohorts = a come-back grid** of the last 12 months of new clients.
4. **Offers & plans is one tab, trimmed.** Email marketing stays on the Marketing page. Reviews and saved kundlis move to the Website tab.
5. **Pay alerts open Insights → Payments** again, with that problem's row highlighted.
6. **A segment's list has group actions:** Make an offer for them, Email them, Download CSV.

## The rules

- **A client** is an email with at least one booking that went through (`went_through()`:
  waiting, confirmed, done, no-show), paid, with a credit or free. The team's own emails are
  left out everywhere (`is_team_email()`). The old `insights_clients()` didn't do this; the new
  one does.
- **Their first booking** is their first one that went through (by when it was made). This is
  the same "new client" rule as the offers' New clients audience.
- **Last seen** is their latest session held, or their latest booking that went through if no
  session has been held yet.
- **Booked ahead** means a confirmed session still to come, or a request waiting.

### Life stages (they don't overlap; together they're every client)

| Stage | Who |
|---|---|
| **New** | First booking made in the period |
| **Returning** | Not new, last seen within 6 months, or booked ahead |
| **Drifting** | Last seen 6–12 months ago, nothing booked ahead |
| **Lapsed** | Last seen over 12 months ago, nothing booked ahead |

Two **badges** run across the stages and are shown beside them, not added to the total:

- **Loyal**: the existing Loyal rule (`loyal_count()` / the badge's threshold and overrides).
- **On a plan**: an active plan or credit pack now.

The stage counts are "as of the end of the period". Their change is against "as of the
period's start".

### Come-back grid

- **Rows:** the IST month of each client's first booking, for the last 12 months.
- **Columns:** 1, 2, 3, 6 and 12 months after it. Only months that have fully passed are shown;
  the rest are left blank.
- **A cell** = the % of that month's new clients who made another booking that went through
  within that many months, shaded gold (one hue, light to dark). Hover shows "{n} of {total}".
- **Clicking a cell** opens that month's new clients, with those who came back marked.

## Clients tab (owners and team; money for owners only)

1. **Stage strip:** four stage cards (count, change, a one-line meaning) plus the Loyal and
   On a plan badges. Each card opens its list. Drifting is gold-edged as the one to act on.
2. **New and returning:** the existing series chart, redrawn in ECharts with the ghost line
   for the period before.
3. **Come-back grid**, with a one-line takeaway (e.g. "Clients from October came back most: 42%
   within 3 months").
4. **Where new clients came from:** their first booking's source (website source or link,
   WhatsApp, New booking by the team, plan), as ranked bars.
5. **Top clients:** by money for owners, by sessions for the team. Plus the median **days to
   come back** and **languages**.

**A segment's list** (the side sheet, infinite scroll) shows name, last seen, sessions,
upcoming and money (owners), with their page, WhatsApp and email. Its group actions:

- **Make an offer for them** opens New offer with the audience "Hand-picked" and these clients
  filled in.
- **Email them** opens New campaign with the audience "Chosen", filled with those who are
  subscribed, and says how many aren't.
- **Download CSV**, as on the other lists.

The clients are handed over through `sessionStorage`, because a list can be too long for a link.

## Offers & plans tab

**Offers** (period, by booking made). The team sees uses and new clients, without money.

- **Per offer:** uses, discount given, money brought in (after refunds), **new clients won**
  (the offer was on the client's first booking), and **cost per new client** (discount ÷ new
  clients). Ranked bars by money brought in, with a takeaway naming the best offer for new
  clients.
- **Free requests (100% off)** are counted, apart from the money.
- **Codes typed on the booking page** (from visits, kept 90 days): tried, worked, didn't work.

**Plans** (period):

- active plans and credit packs now, and ending in the next 30 days (this opens the list, with WhatsApp)
- **renewals:** of the plans that ended in the period, how many clients started another within 30 days
- credits given, used, and unused when they expired
- plan money (owners)
- payment links sent / paid / expired, and plan checkouts started / paid

**Moved out:**

- Email marketing (subscribers, campaigns) stays on the Marketing page.
- Reviews received / shown and kundlis saved become a small **"Free tools & reviews"** panel
  on the Website tab.

## Switching on

- `INSIGHTS_ON` becomes on by default in production. `NEXT_PUBLIC_INSIGHTS=off` can still hide it.
- The owners' "having trouble paying" email and the team's push open
  `/dashboard/insights/?tab=payments&problem=<id>`. The Payments tab scrolls to that row and
  highlights it.

## Parts (in order)

1. **Clients data:** a new migration with `insights_clients()` (stages, badges, cohorts,
   first-booking sources, team left out) and `insights_client_rows()` (the clients behind a
   stage, a badge or a month). Plus DB tests. *Built.*
2. **Clients tab:** in the new style, in `insights/clients/`. *Built.*
3. **Offers & plans data:** a new migration replacing `insights_plans()`, plus the Website
   tab's reviews and kundlis (`insights_website_extras()`) and the `ending` list. Plus DB tests. *Built.*
4. **Offers & plans tab:** in `insights/offers/`; the Website tab panel. *Built* (`insights/tabs.tsx` removed with it).
5. **Group actions:** pre-filling New offer and New campaign.
6. **Switch on:** the pay alerts' links and the highlighted row.
7. **Clean up:** remove `insights/tabs.tsx` and the hand-drawn pieces in `charts.tsx` that
   nothing uses any more; update the docs and the skills; remove this file.

Each migration is pushed to test only with the user's go-ahead. The release is one pull request
into `production`, as before.
