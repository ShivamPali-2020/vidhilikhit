---
name: vidhilikhit-subscriptions
description: Subscription plans and clients' credits in Vidhilikhit - plans Siddhesh defines (price, length, lines of credits for consultations), assigning them to clients (paid directly or complimentary), booking a consultation with a credit (no payment), the credit record and the team's adjustments, the dashboard's Plans pages, the client's account view, and expiry emails. Use before touching plans, credits or subscription booking.
---

# Subscriptions (plans and credits)

Built November 2026. Related: `docs/booking-payments/SKILL.md`, `docs/offers/SKILL.md`, `docs/dashboard/SKILL.md`, `docs/supabase/SKILL.md`. A plan is credits for consultations, for a set time: the client books covered consultations without paying each time.

## The shape

- **A plan** (`subscription_plans`, owners only): a name/description/ribbon in each language, a price, a validity (`{count, unit}` of days or months), and **lines**. Each line is `{ id, services: [slug…], credits }`: credits for one consultation, or a **pool** shared by several ("any 3 of Career, Prasna, Vastu"). Listed on the website (`shown`) or given by link/hand only; `active` (new clients can get it) and `archived_at` (set aside; those who have it keep it).
- **A client's subscription** (`client_subscriptions`, by **email** - the email they sign in with): a **snapshot** of the plan as it was (so editing the plan later never changes what someone has), `starts_at`/`ends_at`, `status` (active or cancelled), `source` (purchased or assigned), `paid_by` and the amount (owners only, `subscription_amounts()`). `notices_sent` tracks which expiry emails went out.
- **A credit used = a booking** (`bookings.subscription_id`, `subscription_line`, `plan_label`, `paid_by = subscription`). A booking **holds** its credit while `awaiting_approval`, `confirmed`, `completed` or `no_show` (`holds_credit()`); declined, expired and cancelled ones give it back - **any cancellation returns the credit** (the owner's choice), a no-show uses it. No `payments` row; `amount_paise` 0, no `list_price_paise` (so `bookings_price_adds_up` holds).
- **The team's changes** (`subscription_events`): assigned (`granted`), credits given/taken back (`adjusted`, + or −), validity moved (`extended`), `cancelled`; each with who (`by_name`) and why.

## Shared rules (pure, relative imports, tested)

- `src/lib/subscriptions/plans.ts`: `cleanPlanLines`/`cleanSnapshot`/`cleanValidity` (validation), `planWordsIn` (language fallback), `totalCredits`, `planWorthPaise` (credits × today's prices; a pool at its cheapest consultation, so Worth is never overstated), `planEndsAt`/`istMidnight`/`istDate`/`lastDayOf` (dates in India time; months keep the day of the month).
- `src/lib/subscriptions/credits.ts`: `lineBalance` (a line's counts → `{ total, adjusted, waiting, used, left }`), `subscriptionState` (`upcoming`/`active`/`ending`/`ended`/`cancelled`; "ending" = 30 days or less left), `pickCredit` (the credit a booking uses: the subscription **ending soonest** that covers it with a credit left, and a line for that consultation before a pool; else a reason: `no_plan`, `not_covered`, `used_up`, `after_end`, `before_start`), `creditWindowEnd`, `creditsLeft`, `daysLeft`.
- Types: `src/types/subscription.ts`.

## Database (`20261112100000_subscriptions.sql`)

- `check_subscription_credit()` - a trigger on insert (when `subscription_id` set): the subscription (locked `for update`) is active, the client's (email), covers this consultation on that line, runs at the session's time, and has a credit left (`subscription_line_counts()`); else `plan_not_active` / `plan_not_yours` / `plan_outside_dates` / `plan_not_for_this` / `plan_used_up`. So two bookings can't spend the last credit.
- Reading: `subscription_line_table()` (service role, no checks - the backend's), `subscription_lines()` (the team, or the subscription's own client), `subscription_amounts()` (owners), `subscription_credits_left()`.
- The team's changes (checked, owners + team; cancel is owners only): `adjust_subscription_credits(id, line, credits, note)` (never below what bookings hold), `extend_subscription(id, ends_at, note)` (never before a session it holds), `cancel_subscription(id, note)`.
- Lists: `dashboard_subscriptions(tab, query, limit, offset)` + `dashboard_subscription_counts()` (active / ending within 30 days / ended; a search looks through all). `dashboard_bookings()` was recreated to also return `combo`, `questions`, `subscription_id`, `subscription_line`, `plan_label`.
- Expiry (the sweep, service role): `claim_subscription_notices(limit)` returns active subscriptions due one notice - **ended** (past its end), then **ending** (30 days before for plans ≥ 90 days, else 7), then an unused-credits **nudge** (credits left, 20 to 2 days before) - marks it in `notices_sent` so each goes once; `release_subscription_notice()` gives one back when its email fails.

## Backend (`supabase/functions/_shared/`)

- `booking-service.ts`:
  - `creditAvailability(slug, email)` → open times only while a plan of theirs covering it runs (`creditWindowEnd`), the consultation's form, and the covering plans. Works whatever the booking mode (no payment).
  - `bookWithCredit(input, visitor)` (signed in) - like a free request: inserts `awaiting_approval`, `paid_by = subscription`, the credit chosen by `creditFor()` (= `pickCredit`), the usual received/owner emails and request event. The database checks the credit again.
  - `assignSubscription(input, adminId)` (owners) - the plan as it is now, this client's own start/last day/credits per line, paid directly (amount) or complimentary; records `granted` (who, note) and emails the client their plan (`subscriptionEmail`) when `notify`. **One running plan of a kind at a time:** it refuses (`409 plan_already_active`) when the client already has an **active** subscription of the **same plan** whose window overlaps the new one. A **renewal** (starting the day after the current one ends) doesn't overlap, so it's allowed.
  - `sendPlanNotices()` in the sweep - sends the expiry emails (`subscriptionNoticeEmail`).
  - `publicPlans()` → the plans shown on the website (`shown`, `active`, not archived, in `position` order), each with its Worth at today's prices. Public, read with the service role (the table is owner-only under RLS).
- Routes: `subscriptions/routes.ts` - signed in (verified email): `GET /api/subscriptions/availability`, `POST /api/subscriptions/book`. **Public, no sign-in** (identified by the typed email - anyone who knows a subscriber's email can use the credit; Siddhesh still approves every request): `GET /api/subscriptions/covered?service&email` and `POST /api/subscriptions/book-by-email` (a guest booking, `user_id` null). `owner.ts` - `POST /api/admin/subscriptions` (owners). `app.ts` - `GET /api/plans` (public, cached a minute: the website's Subscriptions band and `/plans/`) and the **online purchase** routes `POST /api/plans/order`, `POST /api/plans/verify`, `GET /api/plans/order/:id` (public, guest by email). A client's own plans and credits are read straight from Supabase under RLS.
  - `bookWithCredit(input, visitor)` takes `visitor.id` as `string | null` (null = a guest, the public email path). `creditAvailability` also returns `asks` (the consultation's built-in form kind) so the no-login dialog knows which fields to show.
- Website, no sign-in (`components/section/consultations/PlanByEmailDialog.tsx`): every consultation card shows **"Have a plan? Book free"** (`ConsultationExplorer` owns the dialog; `ui.json` → `booking.planCredit`). The client types their email and name, the dialog checks coverage (`creditByEmail`), and on a covering plan shows the open times and the consultation's form, then sends a request (`bookWithCreditByEmail`) - no payment, no login. **When the visitor is signed in** (`useSession` + `loadProfile`) it prefills the email, name, phone and the self birth chart from their account, so a logged-in client with a plan barely types anything. It renders through a portal to `document.body` (the consultations section is `isolate`).
- **The normal checkout waives the price for a credit** (`BookingFlow.tsx`, online mode): the pay step's `api.quote` now sends the contact **email and the chosen time**, so when that email has a covering credit the quote comes back `payPaise: 0` with `credit: { plan }`. The pay step then shows a **"Covered by your {plan}"** card (`book.json` → `booking.pay.credit`, hiding the price/code box) and **Send request**; `createOrder` sees the credit and routes to `bookCredit` (a request, `paid_by = subscription`, the credit held) instead of charging. A credit only kicks in when there's still something to pay - an offer that already made it free wins (no credit spent). `bookCredit` is the shared internal helper behind `bookWithCredit`, the no-login path and the checkout.
- Emails (`emails/booking-emails.ts`, en/hi/mr): `subscriptionEmail` (the plan, when it was given, what it includes as a **"What's included" bulleted card** - one line per credit line via the layout's `list` field - then how to book and how renewing works as `afterNote` body lines), `subscriptionNoticeEmail` (ending / nudge / ended); a credit booking's received/declined/cancelled/owner emails say "covered by your {plan}" and "the credit goes back" (`BOOKING_COPY[*].plan`, `.subscription`).

## Dashboard (`/dashboard/plans/`, `docs/dashboard/SKILL.md` → Plans)

- **Plans** (`plans/PlansPage.tsx`): **Clients with plans** (running / ending in 30 days / ended, searched and paged by the database, each opening that client's plan) and, for owners, **Your plans** (cards). **New plan** and **Give a plan** (owners). Team members see the clients' plans only.
- **One plan** (`plans/PlanEditor.tsx`, owners): start from an idea or blank; words per language; **lines** (one consultation or a pool, credits, each line's worth); price and length (Worth from today's prices, quick discounts, presets); who can get it; a live `PlanCard` preview and "Ready to go live"; archive or delete (a plan nobody has had).
- **Give a plan** (`plans/AssignPlan.tsx`, owners): find a past client or type an email; a plan; start and last day and credits per line for this client; paid directly (amount) or complimentary; a note; email them their plan. It's theirs at once. When the chosen client already runs this plan it shows the **"Already has this plan"** warning (`assign.clash.*`) and disables the button (a renewal starting after the current one ends isn't a clash); a milder note (`assign.clash.other`) shows when they run a different plan. The backend's `plan_already_active` is the real guard.
- **One client's plan** (`plans/SubscriptionDetail.tsx`): credits per line (used / waiting / left, `CreditMeter`) with **Give** / **Take back** (recorded, with why) and **Book with it**; **Change the last day**; owners **Cancel**; the sessions booked with it; the history. The team can change credits and the last day; only owners see the amount and cancel.
- **Where plans show:** `PlanBadge` (gold crown) on the Clients list (`loadRunningPlans`), a client's page (`plans/ClientPlans.tsx` panel), and a booking's page (a chip opening the plan); `ComboMark` and the plan chip sit together. New booking offers a **Plan credit** kind when the picked client has a plan covering the chosen consultation.
- Data: `src/lib/dashboard/subscriptions-data.ts`. Nav item **Plans** (team too; `DashboardNav.tsx`).

## The client (account page, `docs/sections/SKILL.md`)

- **Your plans** (`components/section/account/AccountPlans.tsx`): the signed-in client's plans (running first), each with credits per consultation and a **Book** button (a pool asks which consultation). `loadMySubscriptions` **filters by the signed-in person's own verified email** on purpose: RLS lets an admin (owner or team) read every client's subscription for the dashboard, so without that filter an owner's own account page would list everyone's plans.
- **Booking with a credit** (`PlanBookingFlow.tsx`, a dialog): open times for the consultation while the plan runs, its own form (birth / couple / property / question, a combo's form, extra questions), the WhatsApp number (from the profile, or asked), then **Send request** (`api.bookWithCredit`) - a request for Siddhesh, no payment, **whatever the booking mode**. The account's saved details prefill it: phone from `contact`, and the self birth chart (name, date, time, place) from `savedBirth` (the profile's `birthDetails`, threaded `AccountHome → AccountPlans → PlanBookingFlow`); the partner chart stays empty. Shows a link to the request's status page. The dialog renders through a portal to `document.body` so its overlay clears the `isolate` account section. The booking page's time and details labels are passed from the build.
- A booking paid with a credit shows a **Plan** mark on the booking page, the status page and "My bookings"; its emails say so.

## Public plans (the website)

- **Subscriptions band** (`components/section/consultations/SubscriptionsBand.tsx`): on the Consultations page (`/services/`, grid variant) it's the **third band** after singles and combos; it reads `GET /api/plans` on the client and **hides itself when there are no shown plans**. The band has `id="plans"`, so the account's "Renew / See plans" links to `/services/#plans`. Each plan is a `PlanCard` whose action depends on the booking mode (`canBuy = isFeatureOn("booking")`, passed from `Consultations.tsx`):
  - **Online mode (Cashfree / Razorpay):** a **"Get this plan"** button opens `PlanCheckout.tsx` - the client buys and pays online (see below).
  - **WhatsApp mode:** a **WhatsApp enquiry** (`plans.enquire` / `plans.enquiry`, prefilled with the plan's name and price); Siddhesh assigns the plan by hand.
- **Buying a plan online** (`PlanCheckout.tsx` + `POST /api/plans/order` → `purchasePlan`): a **guest by email** (like a booking - signed in or not), prefilled from the account when signed in. The order is priced at the plan's price **after any plan sale** (`offers.planSales`) and **charged in full** - a plan is a direct sale, not a held request, so for a gateway that holds (Razorpay) the backend **captures immediately** on payment. A `plan_orders` row (migration `20261114100000_plan_orders.sql`, backend-only) holds the purchase while the client pays; on a successful payment (the payment window's `POST /api/plans/verify`, or the gateway webhook, whichever first - idempotent via a `created → paid` claim) it becomes a `client_subscriptions` row (`source 'purchased'`, `paid_by 'online'`) and the buyer gets the "Thank you for choosing" plan email. `GET /api/plans/order/:id` is polled after paying (the webhook may make the subscription first). Buying a plan you **already run** is a **renewal**: it starts the day after the current one ends (`planStartEnd`), so nothing overlaps or is lost.
- The same component takes `variant="page"` (just the grid, with an empty message) for a standalone `/plans/` page when one is added.
- Only plans marked **On the website** show; link-only and given-only plans stay private (`shown`).

### Renewal and deleting a plan

- **Renewal** is not "re-subscribe to the stored plan": a client whose plan is **ending / ended / cancelled** sees a **Renew** link (`AccountPlans.tsx`, `plans.renew`/`renewHint`) to `/services/#plans`, where they pick a **currently available** plan. A deleted plan is simply not there - nothing resurrects its snapshot.
- **Deleting** a plan nobody has had is a hard delete (`deletePlan`); a plan someone has had can only be **archived** (`PlanEditor` checks `client_subscriptions` by `plan_id` and shows `danger.inUse`). Either way the holders are untouched - each `client_subscriptions` row keeps its own `snapshot`, and `plan_id` is `on delete set null`, so their credits and plan details survive the plan being removed from the offer list.

## Rules

- **The database decides a credit.** The browser never spends a credit the trigger wouldn't allow; two bookings can't take the last one.
- **A subscription keeps a snapshot** of its plan: editing a plan changes only new buyers; to change one client's, adjust it on their page (recorded).
- **The email is the key.** Credits are by the email the client signs in with; a plan assigned to an email with no account appears once they sign in with it. Booking a credit needs sign-in.
- **The session must happen before the plan ends** (the time picker stops at the end). Siddhesh extends validity for anyone, but never before a session it already holds.
- **Offers never apply to a credit booking** (there's nothing to pay); at checkout the credit only takes over when an offer hasn't already made it free, so the two never double up. A **plan sale** (`offers.planSales`, a `plans`-scope offer) does apply to **buying** a plan online: the order is charged at the plan's price after the sale.
- New migrations only after `20261112100000` once it's live; until then edit it (it's uncommitted).

## Tests

`src/lib/subscriptions/subscriptions.test.ts` (plans, credits, picking); `supabase/tests/subscriptions.test.ts` (access, the credit trigger, the team's changes, the lists, the expiry claim); `supabase/functions/_shared/bookings.test.ts` → "plans and credits" (assigning, the same-plan clash, booking with a credit in any mode, the normal checkout waiving the price for a covering credit, **buying a plan online and the renewal start date, online purchase needing online mode + the shown price**, pools, giving credits back, the owner's credit booking, the sweep's expiry emails).

## Not yet

- **Offers on plans** are live as a **display discount**: a plans-scope sale (Offers → scope **Subscription plans**) shows a crossed-out price and saving on the public plans band (`docs/offers/SKILL.md` → Offers on plans). It isn't yet charged at a checkout.
- (Built 2026-11-14) **Buying a plan online** is done (guest by email, purchase + renewal, `plan_orders` + `purchasePlan`); in WhatsApp mode the band still falls back to a WhatsApp enquiry and hand-assigning.
- **Loyalty badges** (`docs/dashboard/SKILL.md` → Client types): tracked separately.
