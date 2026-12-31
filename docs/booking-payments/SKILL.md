---
name: vidhilikhit-booking-payments
description: Consultation booking and payments (Cashfree, Razorpay or PhonePe, one contract) in Vidhilikhit - the booking page and status page, open times (only confirmed sessions take a time; many clients may request one), payments held until Siddhesh confirms (Razorpay) or charged at once and refunded in full if he doesn't (Cashfree, PhonePe), confirming at another time, rescheduling, Google Calendar with Meet links, cancellations and refunds under the policy, the webhook and the 5-minute sweep. Use before touching booking or payment code.
---

# Booking and payments

Built in Phase 4. Design notes: `docs/PLAN.md` §8. The backend side is in `docs/backend/SKILL.md`, the tables in `docs/supabase/SKILL.md`.

## The journey

1. **Book** (`/book/<slug>/`, `BookingFlow`): time → details → contact → pay, one step open at a time (finished steps fold into a line with "Change").
   - **Contact** ends with an unticked box, "Send me offers, festival greetings and news by email" (`book.json` → `contact.marketing`); ticked, the order carries `marketing: true` and the backend subscribes the email to marketing emails (docs/dashboard/SKILL.md → Campaigns). Never ticked for them.
   - **Time:** today + 30 days. A strip of days (closed or full days dimmed), then that day's times grouped into morning, afternoon and evening. Times are IST; visitors abroad also see their own time for the one they pick.
   - **Details**, by the consultation's `asks` (`services.config.ts`):
     - `birth`: birth details;
     - `couple`: two people (Match Making);
     - `property`: the address (Vastu);
     - `question`: just the question (Prasna).
     - Every consultation also offers an optional note.
     - Saved birth details on the device fill it, and Kundli Milan's pair for Match Making.
   - **Contact:** name, email, WhatsApp number (`PhoneField`, international form). A signed-in visitor's profile fills it, and so does a guest's last booking (`vl-booking-contact` on the device).
   - **Pay:** `POST /bookings/order` records the request (`held`) and makes the gateway's order (`PAYMENT_PROVIDER`: Cashfree or Razorpay; see Payment providers); its payment window opens (`src/lib/payments/checkout.ts`, script loaded on demand). The visitor has **10 minutes** to pay ("Finish paying within 08:42"); if the window is closed, "Pay now" reuses the same order. After that, the visitor chooses a time again.
   - **Requests don't take a time.** Several clients may request the same time; only a **confirmed** session removes it from the open times. Siddhesh picks which request to confirm and confirms the others at another time or declines them.
   - **When Razorpay's window closes** (paid, an attempt failed, or a UPI payment still on its way), **Checking your payment** (`PaymentCheck.tsx`) takes the pay step's place: it asks `GET /bookings/:id/payment` every 4 s for up to **3 minutes**, with a ring counting down. The backend asks Razorpay itself (`GET /orders/:id/payments`), so the answer doesn't wait for the webhook. It ends as:
     - **Payment successful** → a moment later, the status page;
     - **Payment didn't go through**, with Razorpay's reason ("Razorpay says: …"), **Try again** (Razorpay's window on the same order while the time is held, else choose a time again) and WhatsApp;
     - **We haven't heard back yet** after 3 minutes (some UPI payments take longer): if money left their account the booking updates by itself; **Check again** starts another 3 minutes.
   - The window closed without a failure: one quiet check in case a UPI payment went through (then the same screen, as paid).
2. **Paid = held, not charged (Razorpay).** Orders use **manual capture**: the payment is only authorised. **Cashfree charges at once** (`canHold: false`): the payment counts as paid the same way, confirming charges nothing more, and a request that doesn't go ahead is refunded in full. The website's words are true for both ("if he can't take it, you get all your money back").
   - Checkout's handler calls `POST /bookings/verify` (signature checked).
   - The `payment.authorized` webhook does the same if the visitor closed the tab. Whichever comes first wins; the second changes nothing.
   - The booking becomes `awaiting_approval` with a `confirm_by` deadline. The client gets "Booking received" and the team gets "New request" (everyone with booking emails on in the dashboard's Team page; by default the owners).
   - **Every payment step is in the booking's history** (`booking_events`), each once, however many times the webhook or the payment check reports it:

     | Kind | When | Dashboard says |
     |---|---|---|
     | `payment_failed` | an attempt failed (note: Razorpay's reason) | Payment failed · Reason: … |
     | `payment_authorized` | the client paid; the money is held | Payment successful · you receive it when you confirm |
     | `payment_received` | the held money was charged (on confirm, a paid link, the `payment.captured` webhook, or a gateway that can't hold) | Payment received |
     | `capture_failed` | confirming couldn't charge it (note: why); the booking stays a request | Couldn't receive the payment, so the session wasn't confirmed |
     | `payment_released` | the gateway gave back a held payment that was never confirmed | Not confirmed, so the payment went back to the client |
     | `refund_failed` | a refund failed, at once or later by webhook | Refund failed |
3. **Status page** (`/book/status/?id=…`, built with WhatsApp booking too, since the team's bookings made in the dashboard email it; its **Book again** goes to the consultation's page then): reads the booking by its long random id and refreshes every 6 s while waiting for Siddhesh. While the client's own payment is on its way (`held`), and after paying a payment link or a failed attempt there, **Checking your payment** takes the status card's place (above). A failed payment's line says why ("The payment didn't go through: …"). It shows:
   - the status card;
   - the details and payment line;
   - a three-step timeline;
   - Join Meet and Add to Google Calendar once confirmed;
   - links to the account and to WhatsApp.
4. **Siddhesh confirms** in the dashboard (`/dashboard/`, `docs/dashboard/SKILL.md`), at the asked time or **at another time** agreed with the client by phone or WhatsApp ("Confirm at another time": an open time, or any time and length he chooses). A time already confirmed for someone else is refused before anything is charged. Then the payment is captured (charged; a request made free by an offer or covered by a plan's credit has nothing to charge, `nothingToCharge()`), and:
   - a Google Calendar event with a Meet link is made on the connected account, and Google emails the client the invitation;
   - the client gets "Confirmed" with the Meet link (and, when moved, the time they first asked for).
   - Without a Google connection it is still confirmed without a link ("Siddhesh will send you the meeting link"); the booking's page then offers **Add Google Meet** (once the calendar is connected) or **Paste a link** (any https meeting link, `POST /admin/bookings/:id/meet`), and the client is emailed "Your meeting link" at once (`meetLinkEmail`, history `meet_added`). A link can be changed later too (Meeting links, below).
   - On a confirmed session's page, **Send on WhatsApp** opens WhatsApp to the client with the time and Meet link in their language, ready to send (free; nothing is sent automatically).
   - Until the session starts, the client can change what they shared and their WhatsApp number on their account page (`POST /bookings/:id/details`, signed in, their own booking; the consultation's form rules apply). The team gets "Details changed" and the booking's history notes `details_changed`. The time doesn't change this way.
5. **Or moves a confirmed session** ("Move to another time", or on the Calendar, after agreeing with the client): the booking keeps its status with the new time, the calendar event moves (Google tells the client), and the client gets "Your session has a new time". The owner can choose an open time (no minimum notice) or **any time and length**: only a clash with another confirmed session (gap included) is refused, outside the hours too; 5 minutes to 12 hours. A new length alone (also while the session runs) isn't emailed: the calendar invitation updates.
6. **Or declines** (optional note). The booking becomes `declined`. Razorpay: nothing is charged, and since it can't release a held payment early, **the money returns when the capture window ends (24 h after paying)**. Cashfree: the payment is refunded in full at once (the status page shows "Refund on its way" until Cashfree's webhook says it's done). Banks then take their usual 5–7 days.
7. **The sweep** (every 5 min):
   - drops orders that were never paid;
   - declines bookings past `confirm_by` (client emailed, payment released);
   - marks confirmed sessions completed an hour after they end;
   - emails **reminders** and **review requests** (below).
8. **Reminder** (`claim_reminders()`): 24 hours before a confirmed session: how to get ready (birth details, questions), the Meet link, and WhatsApp (the published number, with a message about the booking) for another time. Not when it was confirmed or moved within those 24 hours (that email just went), nor in its last hour; a moved session is reminded again for its new time (`bookings.reminded_for`).
9. **Review request** (`claim_review_requests()`): 3 hours after a completed session, sent only between 9:00 and 20:00 IST (so an evening session's goes the next morning), for sessions in the last 7 days. The button opens the review page with the first name, consultation and reference filled in. A client who has reviewed (that booking or under their email) isn't asked, and nobody is asked more than once in 60 days (`bookings.review_asked_at`).
   - Both are claimed in the database (so overlapping sweeps can't send twice), recorded in the booking's history once sent ("Reminder emailed", "Review request emailed"), and given back for the next sweep when the email fails. Timings: `sessionEmails` in `booking.config.ts`.

## Combos

A combo (`docs/catalogs/SKILL.md` → Combos) books like any consultation: one time for its own length, one payment, one confirm. What differs is the form: the booking page shows the combo's own questions (`ComboFields`, the live form from the open times' answer, so a page built before Siddhesh changed it still sends the right answers); the backend checks the answers against the published form (`checkAnswers()`: only its fields, each the right kind, the required ones; New booking takes what he has) and keeps `{ consultations, form }` on `bookings.combo`, so emails, the dashboard and the client's account page read the answers with the form as it was. A client changes them on their account page against that same form. The emails and the owner's email list them under their questions, with "N consultations in one sitting". Refunds work as for any booking; the owners' panel suggests the paid amount split by consultation.

The pay step shows a combo's whole **price ladder**: Worth of N consultations (crossed out) → Combo price → the offer → Total, and "You save" adds both savings (docs/offers/SKILL.md → Price ladder). The booking page, status page, account page and every dashboard list mark a combo with the indigo-and-gold **Combo · 3-in-1** (`ComboMark` in the dashboard; `PublicBooking.consultations` and `AccountBooking.consultations` on the website).

## Extra questions

A single consultation can have Siddhesh's own questions after its built-in form (docs/catalogs/SKILL.md → Extra questions). The availability answer's `form` is a combo's form or a single's extra questions (empty for none, `liveForm()`); the booking page asks them in a fieldset after the usual fields; `sharedDetails()` checks the built-in details as before, then the answers against the questions (`checkAnswers`), and keeps `{ ...details, answers }` with `bookings.questions` = the questions as they were (`20261112090000_booking_questions.sql`). Answers sent for a consultation without questions are dropped. Changing details later (`updateDetails`, `updateDetailsByTeam`) checks against the booking's own copy (`formOfBooking()`). The owner's emails list the answers after the usual facts.

## Meeting links

A session gets a Google Meet by itself; Siddhesh can paste one (no link yet) or **change** it (`PUT /admin/bookings/:id/meet` `{ url, notify }`, `changeMeet()`), to **any https link**: Google Meet, Zoom, Microsoft Teams or another. `meetingLink()` (`src/lib/booking-rules/meet.ts`, tested) cleans it (a Meet link to its plain form; https:// added when missing; http, other schemes, a user name or password, spaces or over 300 characters refused: `bad_meet_link`).
- **Changing:** saved only while the link is still the one he saw; history `meet_changed` (the new link as its note); the calendar event gets the link as its place and in its notes, and Google's own Meet is taken off (`setEventLink`, `conferenceData: null`; Google tells the client), answered as `calendar: "updated"`, `"not_connected"`, `"failed"`, or `"pasted"` when there's no event. With `notify` the client gets **"Your meeting link has changed"** (`meetChangedEmail`) and the app's notification. The same link changes nothing; a session without a link gets it as a pasted one.
- **Words follow the platform** (`meetingPlatform`, `joinWords`): "Join Google Meet", "Join Zoom", "Join Microsoft Teams", or "Join the meeting", on the status page, the account page, the dashboard and every email that carries the link (confirmed, meeting link, new time, reminder, changed); emails say the Google Meet lines only for a Meet link (`joinOther` in `booking-copy.ts` otherwise). The dashboard's WhatsApp message uses `messageOther` for other links.
- The sweep fills only sessions without a link, so a changed one is never replaced. "Add it back" after an event was deleted in Google still makes a new Meet.

## Prices and offers

The backend prices every booking: the consultation's price less the best offer for the client (a sale, their own offer, or their code), quoted at the pay step and checked again with the order (`price_changed` when it moved). An offer can make it free: the request then goes to Siddhesh without paying. What a gateway actually charged (its own offer may take some off) is what `payments.amount_paise` holds; refunds and Razorpay's charge follow it. Everything about offers: `docs/offers/SKILL.md`.

A **plan credit also waives the pay step**: the quote sends the contact email and chosen time, and when that email has a covering credit it returns `payPaise: 0` with `credit: { plan }`; the pay step shows "Covered by your {plan}" and the order books it with the credit (`paid_by = subscription`) instead of charging. A credit only applies when an offer hasn't already made it free. See `docs/subscriptions/SKILL.md` → Booking with a credit.

## Rules (`src/config/booking.config.ts`)

Siddhesh changes the hours, gap, start times, notice and booking window on the dashboard's **Availability** page (`public.availability`, `docs/dashboard/SKILL.md`); the backend lays them over this file each time it works out open times, so the booking page follows at once. The values below apply until something is saved there. The payment, confirmation and refund rules stay in the file only, because the refund policy's words depend on them.

| Setting | Value |
|---|---|
| Hours (IST) | Mon–Sat 10:00–13:00 and 17:00–20:00; Sunday off |
| Gap after each session | 10 min (stored per booking as `gap_minutes`; `busy_until` = end + gap) |
| Start times | every 30 min from opening |
| Minimum notice | 6 h |
| Bookable days | today + 30 |
| Time to pay | 10 min (the order is then dropped; a later payment still revives it) |
| Capture window | 24 h (Razorpay's maximum is 3–5 days) |
| Confirm by | the earlier of 2 h before the session and 24 h − 30 min after paying (`confirmDeadline`) |
| Refunds | ≥ 24 h before a confirmed session: 100%; later: nothing (one free reschedule instead, done by Siddhesh); after it starts: no cancelling |

The backend reads the same config and the same rules code (`src/lib/booking-rules/`: `slots.ts`, `refunds.ts`), so it accepts exactly the times the page offered and charges the price in `services.config.ts`. It never takes a price from the browser. Those files import by relative path only (the backend can't resolve `@/`).

Open times = (working hours + "Available" stretches in Google Calendar) − confirmed sessions (with their gap) − time off − Google Calendar busy times − minimum notice. Siddhesh adds time off on the Availability page (whole days or part of a day; bookings already made stay) or as a busy event in the connected Google Calendar. If Google can't be reached, times are offered without it (each booking is still confirmed by hand); if the saved hours can't be read, the file's values apply. The owner's picker (`GET /admin/bookings/:id/times`) uses the same rules without the minimum notice and up to 60 days ahead, and leaves the booking's own time and calendar event out of the busy times.

## Google Calendar

The connected Google account is the **booking calendar** (meant to be its own Gmail, e.g. booking.vidhilikhit@gmail.com; Dashboard → Settings → Google Calendar, Disconnect and Connect to change it; Disconnect removes the waiting requests' grey events from that calendar and resets the reading of its changes, and so does connecting another account without disconnecting, so the next account's changes are read afresh and the sweep makes the grey events again there (reconnecting the same account only clears an old reading error), while sessions confirmed before keep their events and Meet links in the old calendar). `supabase/functions/_shared/google.ts`; settings in `calendar_settings` (backend only, `GET`/`PUT /admin/calendar/settings`):
- **Busy:** the booking calendar's events (`events.list`): anything opaque blocks booking times; events shown as free, declined, and our grey request events don't. **Other calendars** (owners add them; each shared with the booking account as "See only free/busy", e.g. Siddhesh's personal Gmail) add their busy times (`freeBusy`); the Google card says whether each can be seen.
- **Open:** an event titled **"Available…"** (or "उपलब्ध…") opens those times for booking, even on a closed day (`openSlots`' `open` stretches; steps from the event's start).
- **Meet links by themselves:** every way a session is confirmed (a request, a booking the team makes, a paid payment link) makes the event with a Google Meet and saves the link on the booking; moving a session keeps its link. If Google wasn't connected or didn't answer, or made the event without a link, the sweep gives every confirmed session still to come without a link a Meet (a new event, or a Meet added to its event), soonest first, up to 10 a run, and emails the client "Your meeting link" (`meet_added` in the history). A pasted link is never replaced.
- **Confirmed sessions:** the event with Meet invites the client and everyone on **Also invite** (owners: Siddhesh's personal Gmail, so sessions show in his calendar too). Its `extendedProperties.private` marks it (`vidhilikhit: session`, `bookingId`).
- **Requests:** a grey, tentative, free event "Requested · {consultation} · {name}" (no one invited) is added when a request arrives and removed when it stops waiting (`move()`); the sweep adds missing ones and removes ones left behind.
- **Changes made in Google** (the sweep, Google's `syncToken`; a 410 starts the read again): a session's event moved there → `calendar_flag` `{ kind: "moved", startsAt, endsAt }`, deleted → `{ kind: "removed" }`, with `calendar_moved` / `calendar_removed` in the history. **Nothing moves by itself.** The booking's page (`CalendarFlagCard`) offers **Move the session too** (checked against confirmed sessions; the client is emailed the new time), **Put the event back** / **Add it back** (a deleted one is made again with a new Meet, emailed to the client), or **Leave it** (`POST /admin/bookings/:id/calendar`).
- **Busy events from the dashboard's Calendar** (owners): written to the booking calendar (`vidhilikhit: busy`), removable there.
- The Calendar page reads Google's events for its dates (`GET /admin/calendar`, titles for owners only).
- **Set-up:** the OAuth consent screen must be **In production** (in Testing, Google ends the connection every 7 days); an unverified app's warning is fine, as only Siddhesh connects. Free Google Meet ends calls with 3 or more people at 60 minutes (the combo editor says so for longer combos).

## States

`held` → `awaiting_approval` → `confirmed` → `completed`, with these side paths:
- `held` → `expired`: not paid in time. A payment arriving later revives it as a request (even if the time was confirmed for someone since: the owner's email warns, and he confirms it at another time or declines).
- `awaiting_approval` → `declined`: by Siddhesh or the sweep; the hold is released.
- `awaiting_approval` → `cancelled`: by the client; the hold is released.
- `confirmed` → `refund_pending` → `refunded`: client cancellation 24 h or more before (100%), or an owner cancelling with a refund (the amount he chooses, full by default). The calendar event is removed.
- `confirmed` → `cancelled`: an owner cancelling with nothing back (`cancelled_by_owner`).
- `confirmed` → `cancelled`: the client cancelled less than 24 h before: no refund, the calendar event is removed and the time freed.
- `confirmed` → `confirmed`: rescheduled (recorded as `rescheduled` with the old start), or only its length changed (`resized`, with the old end).

**Bookings the team makes** (`createByOwner`, `POST /admin/bookings`, the dashboard's New booking page): for a client who called or wrote, any consultation (hidden ones too), any future time that doesn't overlap a confirmed session (outside the hours too), as much of the details as Siddhesh has (the client adds the rest from their account), and the client's account when the email has one. `made_by` records the admin; `paid_by` how it's paid:
- **Already paid** (`outside`: UPI or cash to Siddhesh) or **Free** (`free`, amount 0): inserted `confirmed` at once, with the calendar event and Meet and the client's confirmation email (when "Email the client" is on; a free one says "Free" instead of ₹0). Nothing is refundable on the site: the client can't cancel it from their account (WhatsApp Siddhesh), and Siddhesh's **Cancel session** moves it to `cancelled` (`cancelled_by_owner`), removes the calendar event and emails the client his note ("Siddhesh will settle anything you paid him directly").
- **Payment link** (`online`): inserted `held` with `hold_expires_at` = the pay-by time (at least 10 minutes away, before the session), a Razorpay order, and `paymentLinkEmail` (Pay and confirm → the status page). The status page shows **Pay ₹…** (`GET /bookings/:id/checkout`, then Checkout and `/verify`). Paying confirms it by itself (`confirmPaidLink`): charged at once, calendar event with Meet, the client's confirmation, and `ownerPaidEmail` to the team; only the call that records the payment acts (Checkout's handler and the webhook both arrive). If another session took the time meanwhile, it waits as an ordinary request instead. Unpaid by the deadline: the sweep's `expire_stale_holds()` lets the time go (`expired`, "Not paid"). Before that, Siddhesh's **Cancel booking** moves it to `cancelled` (no email; he tells the client).
- **How it was paid directly** (for invoices): Already paid also takes the mode (`method`: `upi`, `bank_transfer`, `cash`, `card`, `other`; the dashboard picks UPI first) and an optional reference ID (`reference`: a UPI transaction id / UTR, a bank reference, a receipt number; trimmed, single spaces, at most 100 characters, `cleanReference()` in `src/lib/payments/direct.ts`), kept as `bookings.paid_via` / `paid_reference`. Owners set or correct them later on the booking's page (`POST /admin/bookings/:id/direct-payment`, owners only, `outside` bookings only, else `not_direct`; recorded as `direct_payment_changed` in the history without the values, since the team reads the history; nobody emailed). Owners read them through `booking_direct_payments()`. Plans given as paid directly keep the same (`docs/subscriptions/SKILL.md`). The shared words are `directPayment` in `src/content/dashboard.json`. Not in the client's emails yet.
- Money paid directly counts in the client's total on the Clients page.

Every change goes through `move_booking()` (one step, recorded in `booking_events`, refuses if the booking already moved; it can also change the time). Two **confirmed** sessions can't overlap: an exclusion constraint on `[starts_at, busy_until)` where `status = 'confirmed'`. Requests may overlap freely.

## The dashboard and the client's list

- **Refunds by an owner** (`POST /admin/bookings/:id/refund`, the booking page's **Refund** and **Cancel session**, `RefundPanel.tsx`): on any booking whose online payment was charged, any amount up to what's left after earlier refunds (pending ones count): **Full**, **Part** (₹, at least ₹1) or, when cancelling, **Nothing**; a note for the client; **Email the client** (on by default). Cancelling a session still to come also removes its calendar event and frees the time; the client's email says all, part or none comes back. Without cancelling (a finished session, goodwill), the booking stays as it is and the client gets "Your refund is on its way" (`refundIssuedEmail`). Normal speed, settled by the `refund.*` webhooks as before. When the gateway refuses the refund, the cancellation still stands and the refund becomes one **to send by hand** (below; the response says `refund: "by_hand"`). Team members can't refund or cancel a confirmed session.
- **Failed payments in the dashboard**: each failed attempt is in the booking's history with Razorpay's reason ("Payment failed · Reason: …"), and a booking still waiting for payment shows "The client's last payment failed: …" on its page. Unpaid bookings still stay out of Requests and the bookings lists (only confirmed money makes a request).
- **Dashboard** (owners and the team, `/dashboard/`, `docs/dashboard/SKILL.md`):
  - **Requests to confirm**: soonest deadline first, each showing whether its time is already confirmed for someone else and how many other requests want it, with the client's details, Call / WhatsApp / email, and Confirm, Confirm at another time or Decline (with a note);
  - **Coming up**: today's and tomorrow's sessions with Join Meet; each booking's page offers Move to another time and Cancel and refund;
  - the Google Calendar connection.
  - **Calendar** (`/dashboard/calendar/`): every booking by day, three days, week, month or schedule, with Google's events, time off and the day's Panchang; requests for the same time stacked (docs/dashboard/SKILL.md → Calendar).
  - The owner's emails link to the booking's page (`/dashboard/booking/?id=…`).
  - **New booking** (Bookings, Home, and a client's page): above, "Bookings the team makes".
- **My bookings** (account page, `AccountBookings.tsx`):
  - shows only the person's own bookings, with the payment line (held / paid / refunded / released) and a Details link to the status page;
  - a long list scrolls inside its card (at most `min(36rem, 75vh)` tall), so it doesn't stretch the page past the column beside it;
  - "Cancel booking" first shows exactly what goes back (`cancellationTerms`, the same function the backend uses). Under 24 hours nothing goes back, so the panel leads with "Ask to move it" on WhatsApp (the policy's free reschedule, which Siddhesh does in the dashboard) and offers "Cancel without refund" second.

## Refunds by hand

PhonePe doesn't give every account a refund API, and any gateway can refuse a refund. So owners can send money back themselves (on the gateway's own dashboard, or by UPI, bank transfer or cash) and record it (`20261219090000_manual_refunds.sql`; sums in `src/lib/payments/refunds.ts`, shared with the dashboard).

**The gateway is tried first.** Every refund the site owes (a request declined, cancelled or not confirmed in time, or paid after another session took its time; a client's cancellation; an owner's Refund or Cancel session) goes to the gateway as before (`refund()` in `booking-service.ts`). If the gateway refuses it, or fails it later by webhook, the booking goes ahead anyway. The money then becomes a refund **still to send by hand**: one `refunds` row per payment with `status = 'owed'` (`oweRefund`, `setOwed`).
- The booking's history gets `refund_owed` (the amount and the gateway's words).
- The owners are emailed (`ownerRefundByHandEmail`: client, amount, why, the gateway's order and payment ids) and pushed (`ownerByHandCopy`, owners only).
- The booking stays `refund_pending`, and the client's page says "Refund on its way" (`refundingPaise` counts owed money).

**What `refunds` holds now:**
- gateway refunds (`by_hand` false: pending → processed or failed);
- refunds sent by hand (`by_hand`, processed), with `via` (gateway / upi / bank_transfer / cash / card / other), `reference`, `refunded_on` (India date, today or earlier, from 2025), the client's `note`, and `by_user` / `by_name`;
- refunds still to send by hand (`owed`);
- a gateway refund stuck on its way that an owner marked done by hand (`failed` with `replaced_by_hand`; its later webhooks are ignored).

Each refund is for a booking (`booking_id`; online ones also name `payment_id`) or for a plan or credit pack (`subscription_id`). The database guard `check_refund_total()` keeps owed + on its way + refunded within what was paid: the payment (online), the booking's amount (paid directly) or the plan's amount. It raises `refund_too_much`, which the backend turns into 409 `too_much`.

**The sums** (`refundSums`): what's been given, what's coming, what's owed, and `canRefundPaise` = paid − given − coming. Owed money is part of `canRefundPaise`.
- **Any refund settles what's owed first.** A gateway refund or one sent by hand shrinks the task.
- A refund sent by hand records how much owed money it settled (`owed_paise`). Lowering or removing it puts that money back on the task (`owedAfterEdit`).
- **Booking status:** a `refund_pending` booking becomes `refunded` once nothing is owed or on its way, or `cancelled` when nothing went back at all (Not owed). A `refunded` booking goes back to `refund_pending` if owed money reappears.

**Owners only** (the team sees no money):
- `POST /admin/bookings/:id/refunds` (`RefundByHandRequest`): any booking whose online payment was charged, or a booking paid directly. `replaces` marks a pending gateway refund as done by hand; it must be the refund's whole amount (`bad_amount`), and only while it's still pending (`not_on_its_way`).
- `POST /admin/subscriptions/:id/refunds`: a plan or credit pack that was paid for (gifts: `not_refundable`). `cancelPlan` ends a running plan too, with a `cancelled` event "Ended with a refund."
- `PATCH /admin/refunds/:id` (`RefundByHandEdit`) and `DELETE /admin/refunds/:id`: correct or remove a refund sent by hand. The client isn't told unless `notify` is on.
- `POST /admin/refunds/:id/not-owed` (`NotOwedRequest`, a reason is required): a refund still to send by hand that isn't owed after all (for example, the client took another time or a credit). The client isn't told.
- Other errors: `too_little` (under ₹1), `bad_day`, `too_much`, `not_found`.

**Telling the client:** with `notify` (on by default for new refunds, off for edits), they get **Refund sent** (`refundSentEmail` / `planRefundSentEmail`: amount, day, how, reference, the note, the usual bank timing) and an app push (`refundSent`).

**History:**
- Booking events: `refund_owed`, `refund_by_hand`, `refund_by_hand_changed`, `refund_by_hand_removed`, `refund_not_owed`. Each note is one line of facts, e.g. "₹3,299 · sent 15 Dec 2026 · by UPI · ref 4123 · by Siddhesh".
- Plan events: `refunded`, `refund_changed`, `refund_removed`.
- Row-level security keeps these events for owners only. Team members and clients don't see them.

**Webhooks:** a refund webhook we don't know (one sent from the gateway's dashboard) is linked to a refund by hand of the same amount that has no gateway id yet. Otherwise it's recorded as a new gateway refund (it settles what's owed). A failed refund webhook puts the money back on the task and tells the owners.

**Past failures:** the migration turned refunds that failed silently before into tasks: charged payments whose booking was declined, expired, cancelled from a request, or left `refund_pending` with no refund, and refunds the gateway failed. Each one is noted in the booking's history.

**The dashboard** (`RefundByHandPanel.tsx`, `RefundsList.tsx`; `docs/dashboard/SKILL.md`):
- On a booking with something still to send by hand, the top shows the **To refund by hand · ₹X** card, with the gateway's order and payment ids, **Mark as refunded** and **Not owed**.
- Otherwise the booking's actions offer **Mark as refunded** (online and paid directly).
- The payment card's refunds list shows each refund sent by hand (day, how, reference, who, note) with **Change** and **Remove**, and a gateway refund still on its way with **Mark as done by hand**.
- A plan's page has a **Refunds** card for owners, with the **Also cancel the plan** switch.
- The home page lists every refund still to send by hand.
- The client's status page adds "Refunded: ₹X" to a booking paid directly.

## Payment providers

The booking code never talks to a gateway directly: it goes through one contract, so another gateway can replace or sit beside Razorpay.

| Side | Where | What |
|---|---|---|
| Backend | `supabase/functions/_shared/payments/provider.ts` | `PaymentProvider`: `createOrder`, `capture`, `refund`, `attempts` (the payment check), `checkout` (what the browser needs), `verifyResult` (the payment window's result), `parseWebhook` (into `authorized` / `captured` / `failed` / `refund` events), and `canHold` |
| Backend | `payments/razorpay.ts`, `payments/cashfree.ts`, `payments/phonepe.ts`, listed in `payments/index.ts` | The three gateways |
| Website | `src/lib/payments/checkout.ts` + `razorpay.ts`, `cashfree.ts`, `phonepe.ts` | `openCheckout({ session, … })` loads the gateway's window for `CheckoutSession.provider`; the result goes back untouched to `POST /bookings/verify` as `{ bookingId, result }` |
| Database | `payments.provider`, `provider_order_id`, `provider_payment_id`; `refunds.provider_refund_id` | Every payment keeps the gateway it was made with (`20261102090000_payment_providers.sql`), so switching never strands an order that is still waiting or being refunded |

- **Which gateway:** an owner chooses in the dashboard's **Settings → Online payments** (`payment_settings`, read for every new order; only a gateway whose keys are set can be chosen). Until then, the backend secret `PAYMENT_PROVIDER` (`cashfree`, the default, `razorpay` or `phonepe`). Switching to another gateway also calls the website's deploy hook (when `DEPLOY_HOOK_URL` is set), so the footer names the new one (Trust marks, below). Cashfree is the owners' choice of default (November 2026); Razorpay stays set up as the alternative. Razorpay holds money until Siddhesh confirms, so a request he doesn't take costs no fee; Cashfree charges at once and refunds it (its fee may stay). The webhook is `/webhooks/<gateway>`; keep both gateways' webhooks set up while both may be used. Switching never strands anything: a payment made with Razorpay is still confirmed or refunded with Razorpay (its keys must stay set until those are settled).
- **The contract also carries:** the client's name, email and phone and the pay-by time for `createOrder` (Cashfree wants them on the order), the order id with every refund (Cashfree and PhonePe refund by order), an async `checkout` (Cashfree's window needs the order's payment session), and `pageOnce` (PhonePe gives its payment page only when the order is made: `createOrder` returns `page` `{ url, expiresAt }`, kept as `payments.checkout_url` / `checkout_expires_at`, and `checkout(orderId, page)` gets it back).
- **A refund webhook without the payment's id** (PhonePe's) is matched by our refund id to the refund we started (`settleRefund`).
- **Health check:** every gateway has `health()` - a lightweight authenticated probe that moves no money (Cashfree reads a probe order that can't exist → a 404 means the keys are accepted; Razorpay lists one payment). It returns `{ ok, configured, live, latencyMs, message }`. `GET /admin/payments/health` (owners) pings them all and names which new orders use; the dashboard's **Settings → Gateway status** card (`GatewayHealth.tsx`) shows Up / Down / No keys with the round-trip time, so an owner can tell if the gateway in use is down and switch in the card above. A new gateway's `health()` goes in beside its other methods.
- **The client's page** (`PublicBooking.payment.refundingPaise`): refunds started but not back yet, so a cancelled request on a gateway that charges at once says "Refund on its way", never "no refund applies".
- **Gateways that can't hold money** (`canHold: false`, common for UPI outside Razorpay): orders are charged when paid. A payment already charged at the request stage counts as paid like a held one; confirming doesn't charge again; a request that doesn't go ahead (declined, cancelled by the client, not confirmed in time) is refunded in full instead of released (`giveBack` in `booking-service.ts`), and the emails say so. The same path handles a `captured` webhook on an unpaid Razorpay order.
- **Adding a gateway:**
  1. Its id in `PaymentProviderId` (`src/types/api.ts`).
  2. A backend file meeting `PaymentProvider` (including `health()`), added to `PROVIDERS` in `payments/index.ts`, with its keys in `env.ts`.
  3. A website adapter added to `OPENERS` in `src/lib/payments/checkout.ts`, its name in `src/lib/payments/names.ts` (`NAMES`), and its mark in `GatewayMark.tsx` when it has a published one.
  3b. Its id in `payment_settings`' check (a new migration) and in `owner.ts`' `gatewayBody`.
  4. Tests beside the Razorpay ones, then set `PAYMENT_PROVIDER` and point the gateway's webhook at `/webhooks/<id>`.
  5. A few words name Razorpay (`book.json` → `pay.secure`, failure lines; `dashboard.json` → payments): change them with the gateway.

## Cashfree

The gateway in use from November 2026 (`PAYMENT_PROVIDER=cashfree`). Files: `supabase/functions/_shared/payments/cashfree.ts` (tested in `cashfree.test.ts` against a fake sandbox in `test-fakes.ts`) and `src/lib/payments/cashfree.ts`.

- **Keys** (backend secrets only): `CASHFREE_CLIENT_ID` (the App ID), `CASHFREE_CLIENT_SECRET` (the Secret Key; it also signs the webhooks), `CASHFREE_ENV` = `sandbox` (test keys, the default) or `production`. Nothing goes in the website's build: the browser gets only each order's payment session and the mode.
- **API:** `https://sandbox.cashfree.com/pg` or `https://api.cashfree.com/pg`, `x-api-version: 2025-01-01` (`CASHFREE_VERSION`). Amounts are rupees with two decimals (`rupees()`).
- **Orders:** our id (`<reference>-<8 random>`), the amount, the client (a hashed id from their email, the phone as 10 digits for India or with its + code, else a stand-in; name and email), `return_url` = the booking's status page, `notify_url` = our webhook, open until the pay-by time but at least 16 minutes (a payment after the booking's own 10 minutes still reaches Siddhesh as a request), and tags (booking id, reference, consultation).
- **The window:** the JS SDK v3 (`sdk.cashfree.com/js/v3/cashfree.js`, loaded on Pay) as a popup (`redirectTarget: "_modal"`). It hands back no signature: a finished window sends `{ order_id }` to `POST /bookings/verify`, and the backend asks Cashfree for the order's payments (`GET /orders/:id/payments`); a `SUCCESS` is recorded as charged. Closed or errored counts as dismissed, with one quiet check. Inside an app's own browser it may leave for the bank and come back to the status page.
- **States:** `SUCCESS` → charged; `FAILED`, `USER_DROPPED`, `CANCELLED`, `VOID` → failed with Cashfree's words (`error_description`, else `payment_message`); `PENDING`, `NOT_ATTEMPTED` → still in progress. Payment groups read as Razorpay's methods (upi, card, netbanking, wallet).
- **Refunds:** `POST /orders/:id/refunds`, standard speed, our `rf-…` id (also the idempotency key). `SUCCESS` → processed; `CANCELLED`, `REJECTED` → failed; others pending.
- **Webhook:** `…/functions/v1/api/webhooks/cashfree`, version **2025-01-01**. The signature is base64 HMAC-SHA256 of `x-webhook-timestamp` followed by the raw body, with the client secret. Events: `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_USER_DROPPED_WEBHOOK`, `REFUND_STATUS_WEBHOOK`, `AUTO_REFUND_STATUS_WEBHOOK`. Ids may come as numbers; they're kept as text. Payment webhooks also come through each order's `notify_url`; refund ones need the dashboard's webhook.
- **Holding money:** Cashfree can hold UPI and card payments only through its server-to-server "pre-authorisation" flow, switched on per account, not in its standard window. So this integration charges at once and refunds requests that don't go ahead. Cashfree may keep its fee on a refunded payment: check the pricing.
- **Testing:** sandbox keys and Cashfree's test cards and UPI ids; a refund note of `SUCCESS` / `FAILED` / `PENDING` simulates that refund result in sandbox.
- **Setting it up:** see `docs/deployment/SKILL.md` → Go-live (keys, webhook, whitelisting the website's domain).

## PhonePe

Added November 2026 (PhonePe PG onboarding; live keys after their approval). Files: `supabase/functions/_shared/payments/phonepe.ts` (tested in `phonepe.test.ts` against a fake sandbox in `test-fakes.ts`) and `src/lib/payments/phonepe.ts`. API: Standard Checkout v2 (OAuth), docs at developer.phonepe.com → Payment Gateway → Website integration → Standard Checkout.

- **Keys** (backend secrets only): `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION` (from PhonePe's Business dashboard → Developer Settings; `1` when unset), `PHONEPE_ENV` = `sandbox` (the default) or `production`, and `PHONEPE_WEBHOOK_USERNAME` / `PHONEPE_WEBHOOK_PASSWORD` (what you type when adding the webhook in PhonePe's dashboard). Nothing goes in the website's build: the browser gets only each order's PhonePe page.
- **Hosts:** sandbox `https://api-preprod.phonepe.com/apis/pg-sandbox` (token and payments); production token `https://api.phonepe.com/apis/identity-manager/v1/oauth/token`, payments `https://api.phonepe.com/apis/pg`.
- **Token:** `POST /v1/oauth/token` (form: `client_id`, `client_version`, `client_secret`, `grant_type=client_credentials`) → `access_token`, sent as `Authorization: O-Bearer <token>`. Kept in the function's memory until 5 minutes before `expires_at` (one per warm instance); a 401 fetches a new one and tries once more.
- **Orders:** `POST /checkout/v2/pay`: our `merchantOrderId` (`<reference>-<8 random>`, at most 63), `amount` in **paise**, `expireAfter` = until the pay-by time but at least 16 minutes, clamped to PhonePe's **5–60 minutes**, `metaInfo` udf1… = the notes (`key:value`), `paymentFlow` `{ type: "PG_CHECKOUT", merchantUrls: { redirectUrl: the booking's page } }`. The answer's `redirectUrl` is the order's PhonePe page, given only this once.
- **Payment links and the hour limit:** a payment link can stay open for days, a PhonePe order an hour. The status page's Pay (`GET /bookings/:id/checkout`, `freshPage()`) reopens the kept page while its order still takes payments (with a minute's margin; see Paying again), else makes a new order for the same amount and moves the payment to it (only while the old one is still the payment's order). It won't while a payment on the old order is on its way (`payment_in_progress`, 409): the client waits for the payment check.
- **The window:** `https://mercury.phonepe.com/web/bundle/checkout.js` (loaded on Pay), `PhonePeCheckout.transact({ tokenUrl, type: "IFRAME", callback })`. `CONCLUDED` → `POST /bookings/verify` with `{ order_id }`, and the backend asks PhonePe (`GET /checkout/v2/order/:id/status?details=true&errorContext=true`); `USER_CANCEL` → dismissed, with one quiet check.
- **Paying again** (fixed 2026-12-31; until then "Pay now" worked once per page load): PhonePe's script remembers every page it opened and refuses one twice ("Token URL should be unique each time!", Insights: Window didn't open). So `openPhonePe` loads a fresh copy of the script before opening the same page again (`dropScript`). It stays the same order, so nobody can pay twice. Never make the address "unique" with extra parameters.
- **Which page to open again:** the booking page, the status page and the credits link ask `/checkout?again=1`. `keptPage()` then asks PhonePe how the order stands (`orderStatus`): still open → the same page; `FAILED` → a new order for the same amount, and the payment waits again (`created`, the old failure stays in the history); paid or on its way → `409 payment_in_progress`, and the page shows **Checking your payment**. A first opening asks PhonePe nothing.
- **States:** order `COMPLETED` / `FAILED` / `PENDING`; each attempt in `paymentDetails` (`transactionId` = our payment id, `paymentMode` `UPI_*` → upi, `CARD` → card, `NET_BANKING` → netbanking). A failure's reason: the order's `errorContext.description`, else its error code in words.
- **Refunds:** `POST /payments/v2/refund` `{ merchantRefundId: rf-…, originalMerchantOrderId, amount }` (paise, at least ₹1). `merchantRefundId` is our refund id; `COMPLETED` → processed, `FAILED` → failed, else pending.
- **Webhook:** `…/functions/v1/api/webhooks/phonepe`. PhonePe sends `Authorization: <SHA-256 hex of "username:password">` (a leading `SHA256 ` and letter case are tolerated). Events (as PhonePe's dashboard lists them) `pg.order.completed`, `pg.order.failed`, `pg.refund.completed`, `pg.refund.failed` (the docs' `checkout.order.*` names are taken too); the webhook's user name and password: letters and digits only, the password with both (the dashboard refuses others); **the payload's `state` decides** (PhonePe's advice), not the event's name. Payment webhooks carry `merchantOrderId`, refund ones `merchantRefundId`.
- **Holding money:** Standard Checkout has none, so it charges at once and refunds requests that don't go ahead (`canHold: false`), like Cashfree. Check PhonePe's pricing for fees kept on refunds.
- **Health:** a fresh token, then the status of an order that can't exist (PhonePe's "no such order" = keys accepted).
- **Testing:** **this account has no PhonePe sandbox (UAT)**, so the test project has no PhonePe keys: changes are checked by `phonepe.test.ts` (a fake sandbox) and then a ₹1 payment and refund on production. With sandbox keys, if PhonePe ever gives them: card `4208 5851 9011 6667` (credit, 06/2027, CVV 508) or `4242 4242 4242 4242` (debit, CVV 936), bank OTP `123456`; UPI with PhonePe's test app (`com.phonepe.simulator`, Android). Things to confirm in the sandbox before going live: the webhook's Authorization format, and that the iframe opens on the live site.

## Trust marks (which gateway)

When clients pay online **with PhonePe**, the website names it with its mark ("Payments secured by PhonePe."); with Cashfree or Razorpay, and always in WhatsApp mode, it keeps the generic "Secure online payments" (`TRUST_GATEWAYS` / `trustGateway()` in `src/lib/payments/names.ts`, the owners' choice):
- **The pay step** (`BookingFlow`, `book.json` → `pay.securedBy`): `POST /bookings/quote` answers `gateway` (the one new orders use, when there's something to pay); before it answers, the one the build saw.
- **The footer's payments badge** (`ui.json` → `footer.paymentsBy`): shown only with online booking (`feature: "booking"`), it names the gateway the build saw: `scripts/content.mjs` asks `current_payment_gateway()` (`20261127090000_phonepe.sql`, the id only, anyone may call it; null before an owner chooses, and then the badge stays "Secure online payments") and writes `src/generated/payments.json`; `PUBLISHED_GATEWAY` in `src/lib/payments/names.ts` reads it. Switching gateway in Settings calls the deploy hook, so it follows within minutes.
- **The marks** (`src/components/common/payments/GatewayMark.tsx`): PhonePe's and Razorpay's symbols (Simple Icons, CC0, from their press kits) in their brand colours (`brand.phonepe`, `brand.razorpay`) on a white tile; Cashfree has none, so a shield. Always beside the gateway's written name.

## Razorpay

- **Keys:** test keys now (the developer's account), Siddhesh's live keys at launch. All are backend secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. The key id reaches the browser only inside the order response.
- **Webhook:** `…/functions/v1/api/webhooks/razorpay`, signature checked with HMAC-SHA256. It needs these events:
  - **`payment.authorized`** (required; it records payments when the tab was closed);
  - `payment.captured`, `payment.failed`, `order.paid`;
  - `refund.created`, `refund.processed`, `refund.failed`.
- **Refunds** use normal speed (instant refunds cost extra). A released authorisation arrives as a refund we didn't ask for and is recorded as `released`.
- **Failures**: `payment.failed` (webhook) and the payment check both record `failed` with Razorpay's `error_description` as `failure_reason`. A later success on the same order still counts (Razorpay can authorise late).
- **Testing:**
  - Use Razorpay's test cards, or the UPI IDs `success@razorpay` / `failure@razorpay`.
  - In test mode, a payment cancelled in the bank's window can count as a success, so test cancellations again in live mode before launch.

## Emails

Sent by the backend through Brevo, or Resend while there's no Brevo key (`supabase/functions/_shared/emails/booking-*.ts`, en/hi/mr, in the booking's language):
- to the client: received, confirmed (Meet link; the first-asked time when confirmed at another time), the meeting link when it's added later, new time (rescheduled), declined (or cancelled by an owner: all, part or none refunded), cancelled (what goes back, or that nothing does), a refund on its way (an owner's refund without cancelling), refund sent (a refund sent by hand, when "Tell the client" is on; also for plans), notes from your session (when Siddhesh shares them from the dashboard), the reminder the day before, and the review request after;
- to the team members with booking emails on (Team page; by default the owners): new request (warning when its time is already confirmed for someone else), client cancelled (in their profile's language). Their buttons open the booking in the dashboard.
- to the owners only (whatever their booking-email switch): a refund to send by hand, when the gateway refused one (`ownerRefundByHandEmail`, with the gateway's order and payment ids).

They need the backend secret `BREVO_API_KEY` (or, for testing, `RESEND_API_KEY`) and `EMAIL_FROM`. Without a key, bookings still work but no email is sent and nothing reports it, so check `npx supabase secrets list` first when an email doesn't arrive; failed sends are in the function logs (`email <key> failed (brevo): …`).

The app's notifications go out at the same moments, to devices that turned them on (docs/app/SKILL.md).

Until a sending domain is verified, Resend delivers only to the Resend account's own address. The owner's emails therefore work, but the client's need the domain step (`docs/supabase/SKILL.md`). The Google Calendar invitation with the Meet link is sent by Google itself, so it reaches clients regardless.

## Payment problems (recorded, followed up)

Every way a payment can go wrong is kept for the dashboard's Insights → Payments (docs/dashboard/SKILL.md → Insights), for bookings, plans and credit links alike (`payment_failures`, `20261218090000_insights.sql`; backend `_shared/insights/payment-problems.ts`):
- **error**: a try the gateway failed, with its code, words, source and method. Razorpay: `error_reason` / `error_code` / `error_source`; Cashfree: `error_details` or `USER_DROPPED` / `CANCELLED`; PhonePe: `detailedErrorCode` / `errorCode` (each gateway's `PaymentAttempt.failureCode` / `failureSource`, and the failed webhook event's `code`, `source`, `method`). Noted from the webhook (`recordFailure`, `failPlanOrder`) and whenever attempts are read (`checkPayment`, `freshPage`, a credit link's `?check=1`), once per gateway try (`unique (provider, attempt)`). A try that fails after one already went through isn't counted.
- **dropped**: the payment window closed without paying and without an error; **not_opened**: it couldn't open (the gateway refused the order, or its script didn't load). The browser reports both (`openCheckout`'s `report`, `reportPaymentProblem` in `src/lib/insights/beacon.ts` → `POST /api/payments/problem`), and the backend notes `not_opened` itself when making the gateway's order fails. Only while it's still unpaid.
- Each is sorted into plain words (`paymentCategory()`: wrong PIN, balance, declined, cancelled, timed out, limit, gateway, closed, not opened, other).

**Follow-up, once, an hour later.** The sweep's `sendPaymentFollowups()` claims (`claim_payment_followups()`, between 1 hour and 2 days after the last try; one per booking or order, ever) anyone still unpaid and, only while it can still be paid (`troubleOf`):
- a payment link (booking or credits) before its deadline → its page;
- a website booking who hasn't booked since → the consultation's booking page ("your time is still open", or, when it's gone, "choose another time": `PaymentTrouble.open` `time` / `another`);
- a plan checkout with no plan bought since → the plans section;

emails the client **Having trouble paying?** (`paymentTroubleEmail`, their language: what it was for, the way to try again, WhatsApp), emails the owners (`ownerPaymentTroubleEmail`: tries, the last problem, **Open in the dashboard** → the booking's page, or the client's page for a plan checkout) and pushes the staff (`staffTroubleCopy`). Otherwise it's marked `skipped`. Anyone the team already emailed a reminder since their last try is skipped.

**Reminders by hand.** Insights → Payments → **Send reminder** (`POST /api/admin/payments/remind`, `remindPayment`: the same client email, only while it can still be paid, else `409 nothing_to_pay`) and the WhatsApp button (`note_payment_whatsapp()`) are recorded in `payment_reminders` and listed with who and when.

**Where they came from.** Website bookings, credit bookings and plan checkouts send the visitor and visit IDs (`journeyFields()` in `src/lib/insights/tracker.ts`; `journeyBody` in the backend) and are stored as `visitor_id` / `visit_id`, so their website journey is kept with them (docs/dashboard/SKILL.md → Insights → Tracking). A team-made booking gets them from the Website ref (`websiteRef` → `visitByRef`; the response says `linked` or `not_found`).

## How clients book (WhatsApp or online)

Owners choose in Settings → **How clients book** (`settings/HowClientsBook.tsx`):
- **WhatsApp:** the consultation buttons open WhatsApp ("Book on WhatsApp", with the consultation, length and price, and an offer's price) and `/book/<slug>/` isn't built; the team adds each booking in the dashboard (**New booking**: Already paid or Free; **Payment link** is hidden). The status page stays (dashboard bookings email it).
- **Online with Razorpay / Cashfree / PhonePe:** the booking pages, paid through that gateway (one without keys can't be chosen).

**Stored** as the content store's `booking` document, `{ "mode": "whatsapp" | "online" }` (owners only, `20261111090000_booking_mode.sql`; shared parser `src/lib/content/booking-mode.ts`). It's a draft until **Publish**, because the website is built with it: `scripts/content.mjs` writes `src/generated/booking.json`, and `features.config.ts` → `BOOKING_MODE` / `booking` follows it. Before an owner first chooses there is no document, and `DEFAULT_BOOKING_MODE` applies (`NEXT_PUBLIC_ONLINE_BOOKING` "on" / "off", else online in preview builds and WhatsApp in production). Choosing a gateway (one ↔ another) applies at once (`payment_settings`).

**The backend** reads the published mode (`content.bookingMode()`; no document: online): with WhatsApp, `GET /bookings/availability`, `POST /bookings/quote` and `POST /bookings/order` answer 503 `not_configured` (the booking page says "Online booking isn't open yet. Please message Siddhesh on WhatsApp", so a page built before the switch is safe during the rebuild), and a new payment link answers 409 `online_off`. Everything already under way goes on: a payment link sent before the switch can be paid until its deadline (`/checkout`, `/verify` and the webhook aren't gated), and paid bookings are confirmed, refunded and auto-refunded through their own gateway. Without any gateway's keys, the same three routes and payment links answer 503 whatever the mode.

## Not yet

- Reminders before sessions, review requests after them, and client self-service rescheduling. Today, "Ask to move it" goes to WhatsApp and Siddhesh moves it in the dashboard.
- Receipts as PDF in the account.
