# Insights Step 3.1: the Monday email and urgent pushes

Status: planned 2026-12-17, decisions agreed. Part 1 (data) built 2026-12-17: migration `20270101090000_insights_alerts.sql`, pushed to test 2026-12-17. Part 2 (Team page), Part 3 (Monday email, with Send me a test) and Part 4 (urgent pushes) built 2026-12-17. When it's built, its rules move into
[SKILL.md](SKILL.md) → Insights and Team, and this file is removed (as Steps 2 and 3's were).

Insights (Steps 1–3) is in production and switched on (v1.2.0). Step 3.1 adds the two alerts
agreed on 2026-12-15: a weekly email to owners, and an app push when something serious is
going wrong.

## Decisions (2026-12-17)

1. **Who gets the Monday email:** owners only. Each owner has a **Monday email** switch and a
   **language** (English, Hindi, Marathi) on the **Team** page. Team members never get it, so it
   always includes money.
2. **What's in it:** last week against the week before, the top 3 findings in plain words, and
   the to-dos. Each line links into the dashboard. Every sentence comes from fixed, tested rules,
   never AI.
3. **When:** Monday 8:00 am IST. "Last week" is Monday to Sunday, India time.
4. **Urgent pushes**, for three problems: **payments failing**, a **request about to expire**,
   and **no bookings for unusually long**.
5. **Who gets the pushes:** an **Urgent alerts** switch per person on the Team page, for owners
   and team, on by default. The pushes name no amounts.
6. **Night:** no urgent pushes 10 pm–7 am IST. A problem still going on at 7 am is pushed then.
   A request about to expire pushes any time, because waiting would let it be declined and
   refunded.

## The Monday email

**Who and when.** Every owner with the Monday email on (it starts on for owners). The sweep
sends it on its first run after Monday 8:00 IST. Each owner gets it once a week
(`insights_alerts_sent`, keyed by the week and the email). If the sweep was down, it still goes
later that Monday; after Monday, that week is skipped.

**Language.** Each owner's choice on the Team page (English to start). Names (sources, offers,
consultations) stay as they are. The words live with the other emails, in three languages.

**1. The week in numbers** (last week ▲/▼ against the week before, each as on Insights):
- bookings (that went through, by when they were made)
- money in (after refunds, from the ledger)
- new clients
- visitors (people, from the daily totals)

**2. The top 3 findings.** The rules (`src/lib/insights/weekly.ts`, tested) build candidates
from the week's numbers, score them, and keep the best 3. If the data is too thin, fewer are
kept, or none. Candidates:
- the number that moved most (at least 25% and 3), up or down
- a best week in the last 52 for bookings or money
- the source that brought the most bookings (at least 2)
- the offer that won the most new clients (at least 2)
- payment failures well above usual (the Needs attention rule)
- more clients drifting than a week ago

**3. To-dos** (as they stand on Monday morning; a line is left out when its count is 0):
- requests waiting
- refunds owed
- interested but didn't book (last 7 days)
- plans ending in the next 7 days
- drifting clients

**Links.** Each line opens its tab in Insights (`?tab=…&period=…`) or its page in the dashboard.
The foot of the email has "Open Insights" and "Change this on the Team page".

**A quiet week** (nothing booked, no money, no visitors) still sends a short email saying so,
so the owners know it's working.

**Send me a test** on the Team page sends the owner their own email now, for last week.

## Urgent pushes

Checked by the 5-minute sweep. Each push goes once per problem (`insights_alerts_sent`, keyed by
the problem). They go to everyone on the team with **Urgent alerts** on who has the app's
notifications turned on.

| Problem | When | Once per | Opens |
|---|---|---|---|
| **Payments failing** | In the last hour: 3 or more failed tries (not closed windows) from at least 2 different people, and nobody's payment went through. The team's own tests are left out. The push names the gateway. | gateway, per 3 hours | Insights → Payments |
| **Request about to expire** | A request (`awaiting_approval`) whose confirm-by deadline is within 2 hours. After that deadline the sweep declines and refunds it. | request | the booking |
| **No bookings for unusually long** | After 8 weeks of bookings, with at least one booking a week usually: no booking that went through for longer than 3 days, and longer than 3× the usual gap between bookings. Visitors kept coming (at least half the usual) when visits are counted. | quiet stretch (until the next booking) | Insights → Journey |

**Night:** 10 pm–7 am IST, payments failing and no bookings wait. The sweep looks again after
7 am and pushes if they're still true. A request about to expire pushes at any hour.

## Team page

Each person's card gets:
- **Urgent alerts** (on or off), for everyone.
- **Monday email** (on or off) and its **language**, for owners only. A team member never gets
  it, whatever the switch said when they were an owner.
- **Send me a test**, on the signed-in owner's own card.

## Parts (in order)

1. **Data:** a new migration.
   - `admin_emails` gets `weekly_email` (owners on), `weekly_locale` (`en`) and `urgent_push`
     (on).
   - `team()` returns them; owners change them like a name (column grants).
   - The table `insights_alerts_sent` and a claim function, so each alert goes once.
   - The service-role functions the sweep calls: `insights_weekly(from, to)` (the numbers,
     candidates and to-dos) and `insights_urgent()` (the problems now).
   - DB tests. *Built.*
2. **Team page:** the switches and the language. *Built.* (Send me a test moved to Part 3, with its route.)
3. **Monday email:**
   - the rules (`weekly.ts`, tested)
   - the email in three languages
   - the sweep's Monday job and the test route
   - backend tests *Built.*
4. **Urgent pushes:** the three rules, night hours, once per problem, and the push words. Plus
   backend tests.
5. **Clean up:** docs and skills (dashboard, backend, app), and remove this file.

Each migration is pushed to test only with the user's go-ahead. The release is one pull request
into `production`.
