---
name: vidhilikhit-dashboard
description: Siddhesh's dashboard at /dashboard (owner and admins, English) — the home page with booking requests to confirm, clashes and other requests for a time, confirm at another time, reschedule, decline, cancel and refund, the bookings list and a booking's page, the Google Calendar connection, access checks, and the planned modules. Use before building or changing dashboard features.
---

# Dashboard (Phase 5, in progress)

Design: `docs/PLAN.md` §10. Booking rules and the backend side: `docs/booking-payments/SKILL.md`.

## What's built

| Page | What |
|---|---|
| `/dashboard/` | Three counts (to confirm, sessions today, next 7 days); **Requests to confirm** (soonest deadline first), each with its actions inline; **Coming up** (today and tomorrow, Join Meet); the **Google Calendar** card |
| `/dashboard/bookings/` | Every paid booking (unfinished payments left out) in four tabs with counts: Requests, Upcoming, Past, Cancelled. Search by name, email, phone or reference across all of them. The tab is kept in `?tab=` |
| `/dashboard/booking/?id=…` | One booking: time, how its time stands, actions, what the client shared, contact, payment and refunds, and its history. The owner's emails link here |

**Requests and clashes.** Only confirmed sessions take a time, so several clients may request the same one. Each request shows:
- its deadline ("Confirm by …");
- **Already confirmed for {name}** when a confirmed session overlaps it (gap included): Confirm is hidden and **Confirm at another time** becomes the main button;
- **N other requests for this time**.

`requestStanding()` (`src/lib/dashboard/standing.ts`) works this out from the loaded bookings; the backend refuses a clash anyway.

**Actions** (`BookingActions.tsx`; each runs on the backend, then the page reloads):
- request: **Confirm**, **Confirm at another time** (pick from the owner's open times: no minimum notice, confirmed sessions and busy calendar times left out), **Decline** with an optional note;
- confirmed and still to come: **Join Meet**, **Move to another time**, **Cancel and refund** (full refund).
- Moving always says "Agree the new time with the client first": the client gets an email, and the calendar invitation updates.

## Files

| Path | What |
|---|---|
| `src/app/dashboard/layout.tsx` | Its own root layout (no site header or footer), `noindex`, the shell |
| `src/app/dashboard/page.tsx`, `bookings/page.tsx`, `booking/page.tsx` | Thin routes; English consultation names |
| `src/components/dashboard/DashboardShell.tsx` | Top bar and navigation; the access check; `useDashboard()` (session, token, first name, words) |
| `DashboardHome.tsx`, `BookingsList.tsx`, `BookingDetail.tsx` | The three pages |
| `RequestCard.tsx` (+ `StandingChips`), `BookingActions.tsx` (+ the time picker panel), `CalendarCard.tsx`, `parts.tsx` (status pill, contact buttons, details, notices) | Pieces |
| `src/components/dashboard/dashboard.schema.ts` + `src/content/dashboard.json` | Every word (English only), checked by `npm test` |
| `src/lib/dashboard/dashboard-data.ts` | Reads from Supabase (admins see everything under row-level security) |
| `src/lib/dashboard/standing.ts` | Clashes and other requests for a time |
| `src/types/dashboard.ts` | `DashboardBooking`, `BookingHistoryEntry`, `DashboardRefund`, `RequestStanding` |

The time picker is the booking page's `TimePicker`, with labels from `dashboard.json` → `time`.

## Access

- Signing in happens on the account page: signed out, the dashboard links to `/en/account/?next=<this page>` and comes back.
- The shell asks `my_role()`; clients see "This page is for Siddhesh and his team". This only picks the screen: row-level security decides what can be read, and every backend admin route checks `is_admin()` again.
- Owners and admins see an **Open dashboard** button on their account page.

## Rules

- English only, one content file; no copy in components (the content test checks every booking-history kind has a line).
- Times are always India time (`IST` in `parts.tsx`).
- Reads go straight to Supabase; anything with money, Google or email goes through the backend (`api.confirmBooking`, `rescheduleBooking`, `declineBooking`, `ownerTimes`, `google*`).

## Still to build (PLAN §10)

Availability (hours, gap, days off from the database instead of `booking.config.ts`), Services, Clients, Payments (CSV), Reviews, Rashifal, Site content with live preview and publish, Access (owner adds admins), Settings; private notes and attachments on a booking; reminders and review requests.
