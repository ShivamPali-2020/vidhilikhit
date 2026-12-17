---
name: vidhilikhit-offers
description: Offers and discounts in Vidhilikhit - Siddhesh's sales (applied by themselves, crossed-out prices and a top banner on the website) and codes (typed when paying, or filled in by a link), for everyone, new clients, Loyal clients, a tag or hand-picked clients; the backend's quote, one offer per booking, limits held by the database, free requests (100% off), what a gateway's own offer (Cashfree, a bank at Razorpay) took off, refunds of what was paid, and the dashboard's Offers pages. Use before touching prices, offers, codes or the pay step.
---

# Offers and discounts

Built November 2026. Booking and payments: `docs/booking-payments/SKILL.md`; the dashboard: `docs/dashboard/SKILL.md`; the tables: `docs/supabase/SKILL.md`.

## Rules

- **The server decides the price.** The website shows the backend's quote; the order is made for the backend's own price, never one the browser sent.
- **One offer per booking: the one that takes most off** (a typed code wins a tie). A code that's valid but beaten says so ("a better offer already applies").
- **The price is locked on the booking** with a snapshot of the offer (`offer_label`: "Diwali offer · DIWALI", and the whole of it in `offer_details`: name, kind, code, audience, terms, what it took off, `BookedOffer`); later edits to the offer change nothing already booked.
- **Never a price the client didn't see.** The order carries the total shown (`expectPaise`); if it changed meanwhile (the offer ended or ran out), the backend answers `price_changed` and the pay step shows the new total first.
- **Limits are held by the database** (`check_offer_limits()`, locking the offer's row): total uses (`max_uses`) and uses per client (`per_client`, by email). A booking uses its offer while held (hold not run out), waiting, confirmed, done or a no-show; declined, expired, cancelled and refunded ones give it back. The quote counts uses the same way in the database (`offer_use_counts()`; any number of them, `docs/supabase/SKILL.md` → Lists at scale).
- **Refunds come from what was paid.** `payments.amount_paise` is what the gateway charged; every refund, the late-cancellation share and the "Refund" panel follow it.
- Prices are whole rupees; a percentage rounds to the rupee, then its cap ("at most ₹600") applies. What's left is free or at least ₹1 (`src/lib/offers/pricing.ts`, shared by the backend, the website and the dashboard).

**Which consultations** (`offers.services`, `offers.applies_to`): picked ones, or with none picked every consultation (`all`), the single ones only (`singles`) or the combos only (`combos`). The editor offers Single consultations / Combos only while a combo exists, and notes that combos already cost less when an offer covers them. `coversService(rule, slug, combo)` in `src/lib/offers/pricing.ts` decides, everywhere.

**Offers on plans** (`applies_to = 'plans'`): a plans-scope offer is for subscription plans, not consultations - the two never cross (`coversService` returns false for `plans`; `coversPlan(rule, planId)` is true only for `plans`, all plans or the named ids). The editor's **Subscription plans** scope chip sets it (and clears the website banner, since it isn't a consultation sale). A plans-scope **sale** for everyone shows on the website's plans band: `offers.planSales(plans)` finds the best live one per plan, and `publicPlans()` puts it on each `PublicPlan.offer`, so `PlanCard`'s price ladder reads Worth → price → offer → pay (a **display discount**; plans are still given by hand until online purchase is live). The `'plans'` value was added to the `offers.applies_to` check by `20261113100000_plan_offers.sql`.

## Price ladder

A combo (and later a plan) can save twice: its own price below what its parts are **Worth**, and an offer on top. `priceLadder()` (`src/lib/offers/ladder.ts`, tested) turns a price, an optional Worth and the offer's saving into every figure: the top price crossed out (Worth when it's above the price, else the regular price while an offer runs; none when nothing is saved), the steps (`bundle`: Worth − price; `offer`: what the offer takes off the price), what the client pays, and the whole saving with its percent (rounded down, never more than it saves). A percentage offer is taken from the **combo's price**, not its Worth (as before).
- **Cards** (`OfferPrice` with `worthInr`): one crossed-out figure (where the saving starts) and the big final price; `HowYouSave` under the name: **You save ₹5,000 · 25% off**, and with two steps a tap-to-open **How you save** (Worth ₹20,000 / Combo price −₹3,000 / Diwali offer −₹2,000 / You pay ₹15,000). Words: `ui.json` → `offers` (`youSave`, `howYouSave`, `hideSaving`, `worth`, `bundle`, `offer`, `youPay`).
- **Pay step** (`PayOffer` with `combo`): Worth of N consultations (crossed out) → Combo price (−its saving) → the offer → Total, and "You save" adds both (`book.json` → `pay.lines.worth`, `comboPrice`).
- The backend's quote is unchanged: it prices the combo's own price less the offer; Worth is shown only, never charged.

## Kinds and audiences

| | |
|---|---|
| **Sale** (`kind = sale`) | Applies by itself to everyone it's for. For everyone: the website shows its prices crossed out. |
| **Code** (`kind = code`) | The client types it at the pay step (any case; spaces dropped), or a link fills it in (`?code=DIWALI` on any page: kept for the visit by `src/lib/offers/link-code.ts`, from the first page on; the address-bar cleaning of tracking tags leaves it there). While booking is on WhatsApp, a booking button's message says it ("Offer code: DIWALI", docs/dashboard/insights-tracking.md → The WhatsApp ref). Default one use per client. |
| Everyone (`all`) | Anyone. Only these can show in the banner. |
| New clients (`new`) | No earlier booking with that email that went through (waiting, confirmed, done, no-show; paid, free or paid to Siddhesh). |
| Loyal (`loyal`) | 10 sessions held or an owner's choice (`src/lib/clients/loyalty.ts`); the quote asks the database for this one client (`client_is_loyal()`). |
| A tag (`tag`) | `client_tag_members` (e.g. Family). |
| Hand-picked (`chosen`) | The emails ticked. |

Offers for some clients apply by themselves once the client gives their email (the quote is asked with it at the pay step: "Family · for you"). Eligibility is by email: confirmations and the Meet link go only to that address, and Siddhesh sees the offer on every request.

**Free (100% off).** No payment window: "Send request" sends the booking straight to Siddhesh as a request (`awaiting_approval`, `paid_by = free`, no `payments` row), with the usual emails and notifications. He confirms or declines it like any other (nothing to charge or refund). One waiting free request per email (`free_waiting`). The client can cancel their own (not one Siddhesh made free in the dashboard).

## Backend (`supabase/functions/_shared/offers/offers.ts`)

- `GET /api/offers` (public, browsers keep it a minute): sales running now for everyone, and codes in the banner, with each consultation's price with them (`PublicOffer`). Used up ones are left out. Readable without payments set up.
- `POST /api/bookings/quote` `{ service, email?, code? }`: `OfferQuote` (`pricePaise`, `discountPaise`, `payPaise`, the offer, and the code's status: `applied`, `unknown`, `ended`, `not_started`, `paused`, `not_for_this`, `not_for_you`, `used_up`, `already_used`, `better_offer_applied`).
- `POST /api/bookings/order` takes `code` and `expectPaise`; free → `FreeRequestResponse` (`free: true`, no checkout). The trigger's refusal (`offer_used_up`…) becomes `price_changed`.
- History: `offer_applied` (the offer's label) when booked; `gateway_offer` when a gateway charged less.
- Emails: the facts list the offer ("Diwali offer · DIWALI (−₹500)"); "Booking received" says held (Razorpay), paid (Cashfree: all of it back if he can't take it) or free; the owner's "New request" says the same.

## Offers at the payment gateway

Cashfree (its dashboard's Offers) and Razorpay (instant bank or card offers) can take some off at their own checkout, on top of ours. The backend reads what was actually charged:
- Cashfree: `payment_amount` and `payment_offers` (the webhook; the payments list for the window's result).
- Razorpay: the payment's `amount` (and `offer_id` with `expand[]=offers` when checking the window's result). The charge after Siddhesh confirms is for exactly the amount authorized.

When it's less than the order asked, `payments.amount_paise` becomes what was charged (`order_paise` keeps what was asked, `gateway_offer` its name) and the booking's `amount_paise` / `gateway_discount_paise` / `gateway_offer` follow through `move_booking()`. Whatever the gateway says about its offer is kept too, on the payment and the booking (`gateway_offer_details`, `GatewayOfferDetails`): Cashfree's offer id, code, title, description, kind (DISCOUNT, CASHBACK, DISCOUNT_AND_CASHBACK, NO_COST_EMI) and cashback; Razorpay's offer id (all it names). A cashback offer takes nothing off, so it's kept with the amount unchanged (history: `gateway_cashback`). Razorpay's webhook names no offer: when Checkout's result (which does) arrives second, it adds the name (`nameGatewayOffer`). Refunds never ask for more than was paid. To avoid two discounts on one booking, keep the gateways' own offers off (Cashfree: Offers & Recovery → Offers, deactivate; Razorpay: Offers, untick "Show offer on checkout") unless both are wanted.

## Website

- `src/lib/offers/live.ts` + `useLiveOffers()` / `useSale(slug)` (`src/hooks/use-live-offers.ts`): read `GET /api/offers` once per visit (kept a minute in the tab). The built page is the same for everyone; sales appear just after it loads. When it can't be read, prices show as built.
- `OfferPrice` (`src/components/common/offers/`): the price, or the sale price with the regular one crossed out and "Diwali offer · until 9 November". On consultation cards, a consultation's page (top, booking card, related list), the booking page's pill and the remedies teaser.
- `OfferBadge` (same folder): a nudge on each consultation an offer covers, on the cards' top edge and in the home page's phone list: what it saves ("20% off", "₹500 off", "Free"; `savingWords` in `src/lib/offers/words.ts` never claims more than the real saving), or for a code in the banner "20% off with code DIWALI" (`codeWords`, `ui.json` → `offers.withCode`). A filled pill in the primary colour with a light crossing it; nothing when no offer applies.
- `SaleBookLink`: "Book on WhatsApp" asks for the offer price while a sale runs (`ui.json` → `booking.whatsappOffer`).
- `OfferBanner`, inside the fixed header: a slim strip for an offer with `banner` (newest first), linking to the consultations; it sets `--offer-banner` so `<main>` moves down by its height. Visitors can hide it (per offer, `localStorage`).
- The pay step (`PayOffer.tsx`): Price / the offer / Total (phones too), "Have an offer code?", each code status in words, "Pay ₹2,799" or "Send request". `BookingSummary` shows the same. Status page and account page: "Diwali offer · DIWALI saved you ₹500", "Free with Family".
- Words: `ui.json` → `offers` and `booking.whatsappOffer`; `book.json` → `pay.code`, `pay.lines`, `pay.free`, `pay.errors.priceChanged` / `freeWaiting`, `status.payment.offer` / `gatewayOffer` / `freeOffer`; `account.json` → `bookings.payment.saved` / `freeOffer`, `cancelFree`.
- SEO data keeps the regular price (a static page can't know when a sale ends).

## Dashboard (owners)

**Offers** (`/dashboard/offers/`, under Bookings after Campaigns): Running (paused too), Coming up, Ended (used up and archived too), searched and paged on the server via `dashboard_offers()` and `dashboard_offer_counts()`; each row comes with its discount, consultations, who, until when, uses ("3 of 50 used") and money ("₹1,500 off · ₹8,397 paid"), added up per offer by the database (single-offer editor usage uses `offer_usage_for()`).

**One offer** (`/dashboard/offer/?id=…`, `?new=1`): name; Sale or Code (Make one: from the name, e.g. "DIWALIOFFER-7K2Q"); percentage (optional cap) or amount, with every consultation's new price ("Free" when it reaches ₹0); every consultation or some; who; start and optional end (India time); limits; the banner (everyone only); Paused. Beside it: the website's own card with the sale, the link to share (Copy, WhatsApp) for codes, and how it did. A used offer is **ended and archived** (its code is free again); an unused one deleted. Saved with the save bar. A note warns when another sale overlaps (the bigger applies) and about gateways' own offers. `?new=1&clients=1` starts it for clients handed over from an Insights → Clients list (**Make an offer for them**, `takeClientHandover()` in `src/lib/dashboard/client-handover.ts`): "Clients I pick" with them ticked, the ideas skipped, a line naming the list, and the save bar open.

Booking pages show Price / Offer / Offer when paying / Paid to owners, then **Coupons used** (`offers/OffersUsed.tsx`): our offer in full (the code typed, with Copy, or how it applied by itself; its terms and who it was for; what it took off; Open the offer) and the gateway's (its title, kind, description, code, what it took off or the cashback, its id there with Copy, where to find it). The team sees the offers' names only. The bookings list shows a coupon chip and finds bookings by a coupon's name or code; an offer's page lists **Who used it** (`OfferBookings.tsx`, six first, then a page at a time). Offers are straight to Supabase under row-level security (owners only, `src/lib/dashboard/offers-data.ts`).

## Tests

`src/lib/offers/pricing.test.ts`; `src/lib/offers/details.test.ts`; `supabase/functions/_shared/offers/offers.test.ts` (sales list, every code status, audiences, orders, `price_changed`, free requests, uses given back); gateway charges in `payments/cashfree.test.ts` and `bookings.test.ts`; `supabase/tests/offers.test.ts` (access, rules, the limits trigger, the team's view).
