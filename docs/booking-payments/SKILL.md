---
name: vidhilikhit-booking-payments
description: Consultation booking and Razorpay payments in Vidhilikhit — the booking page and status page, open times, 10-minute holds, held (manual-capture) payments that are charged only when Siddhesh confirms, the owner desk, Google Calendar with Meet links, cancellations and refunds under the policy, the webhook and the 5-minute sweep. Use before touching booking or payment code.
---

# Booking and payments

Built in Phase 4. Design notes: `docs/PLAN.md` §8. The backend side is in `docs/backend/SKILL.md`, the tables in `docs/supabase/SKILL.md`.

## The journey

1. **Book** (`/book/<slug>/`, `BookingFlow`): time → details → contact → pay, one step open at a time (finished steps fold into a line with "Change").
   - **Time:** today + 30 days. A strip of days (closed or full days dimmed), then that day's times grouped into morning, afternoon and evening. Times are IST; visitors abroad also see their own time for the one they pick.
   - **Details**, by the consultation's `asks` (`services.config.ts`):
     - `birth`: birth details;
     - `couple`: two people (Match Making);
     - `property`: the address (Vastu);
     - `question`: just the question (Prasna).
     - Every consultation also offers an optional note.
     - Saved birth details on the device fill it, and Kundli Milan's pair for Match Making.
   - **Contact:** name, email, WhatsApp number (`PhoneField`, international form). A signed-in visitor's profile fills it, and so does a guest's last booking (`vl-booking-contact` on the device).
   - **Pay:** `POST /bookings/order` holds the time for **10 minutes** and makes a Razorpay order; Razorpay Checkout opens (`src/lib/payments/checkout.ts`, script loaded on demand). If the window is closed, a countdown and "Pay now" reuse the same order. When the hold runs out, the visitor chooses a time again.
2. **Paid = held, not charged.** Orders use **manual capture**: the payment is only authorised.
   - Checkout's handler calls `POST /bookings/verify` (signature checked).
   - The `payment.authorized` webhook does the same if the visitor closed the tab. Whichever comes first wins; the second changes nothing.
   - The booking becomes `awaiting_approval` with a `confirm_by` deadline. The client gets "Booking received" and the owners get "New booking".
3. **Status page** (`/book/status/?id=…`): reads the booking by its long random id and refreshes every 6 s while waiting. It shows:
   - the status card;
   - the details and payment line;
   - a three-step timeline;
   - Join Meet and Add to Google Calendar once confirmed;
   - links to the account and to WhatsApp.
4. **Siddhesh confirms** on the owner desk (account page). The payment is captured (charged), then:
   - a Google Calendar event with a Meet link is made on the connected account, and Google emails the client the invitation;
   - the client gets "Confirmed" with the Meet link.
   - Without a Google connection it is still confirmed, and the desk says to send the link by hand.
5. **Or declines** (optional note). The booking becomes `declined` and nothing is charged. Razorpay can't release a held payment early, so **the money returns when the capture window ends (24 h after paying)**; banks then take their usual 5–7 days.
6. **The sweep** (every 5 min):
   - frees lapsed holds;
   - declines bookings past `confirm_by` (client emailed, payment released);
   - marks confirmed sessions completed an hour after they end.

## Rules (`src/config/booking.config.ts`)

| Setting | Value |
|---|---|
| Hours (IST) | Mon–Sat 10:00–13:00 and 17:00–20:00; Sunday off |
| Gap after each session | 10 min (stored per booking as `gap_minutes`; `busy_until` = end + gap) |
| Start times | every 30 min from opening |
| Minimum notice | 6 h |
| Bookable days | today + 30 |
| Hold while paying | 10 min |
| Capture window | 24 h (Razorpay's maximum is 3–5 days) |
| Confirm by | the earlier of 2 h before the session and 24 h − 30 min after paying (`confirmDeadline`) |
| Refunds | ≥ 24 h before a confirmed session: 100%; later: 50%; after it starts: no cancelling |

The backend reads the same config and the same rules code (`src/lib/booking-rules/`: `slots.ts`, `refunds.ts`), so it accepts exactly the times the page offered and charges the price in `services.config.ts`. It never takes a price from the browser. Those files import by relative path only (the backend can't resolve `@/`).

Siddhesh blocks time off by adding a busy event to the connected Google Calendar: busy times are removed from the open slots. If Google can't be reached, times are offered without it (each booking is still confirmed by hand).

## States

`held` → `awaiting_approval` → `confirmed` → `completed`, with these side paths:
- `held` → `expired`: the hold lapsed. A payment arriving later revives it if the time is still free; otherwise Razorpay releases the money.
- `awaiting_approval` → `declined`: by Siddhesh or the sweep; the hold is released.
- `awaiting_approval` → `cancelled`: by the client; the hold is released.
- `confirmed` → `refund_pending` → `refunded`: client cancellation (100% or 50%), or Siddhesh cancelling (100%). The calendar event is removed.

Every change goes through `move_booking()` (one step, recorded in `booking_events`, refuses if the booking already moved). Two live bookings can't overlap: an exclusion constraint on `[starts_at, busy_until)`.

## Owner desk and the client's list (account page)

- **Owner desk** (owner and admins, `OwnerDesk.tsx`):
  - the Google Calendar connection (connect, reconnect, disconnect);
  - **To confirm**: soonest deadline first, with the client's details, Call / WhatsApp / email, and Confirm or Decline (with a note);
  - **Upcoming sessions**: with Join Meet and "Cancel and refund".
  - The new-booking email's button opens `/account/#owner-desk`.
- **My bookings** (`AccountBookings.tsx`):
  - shows only the person's own bookings, with the payment line (held / paid / refunded / released) and a Details link to the status page;
  - "Cancel booking" first shows exactly what goes back (`cancellationTerms`, the same function the backend uses). Under 24 h it also offers "Ask to move it" on WhatsApp: the policy allows one free reschedule, which Siddhesh does by hand for now.

## Razorpay

- **Keys:** test keys now (the developer's account), Siddhesh's live keys at launch. All are backend secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. The key id reaches the browser only inside the order response.
- **Webhook:** `…/functions/v1/api/webhooks/razorpay`, signature checked with HMAC-SHA256. It needs these events:
  - **`payment.authorized`** (required; it records payments when the tab was closed);
  - `payment.captured`, `payment.failed`, `order.paid`;
  - `refund.created`, `refund.processed`, `refund.failed`.
- **Refunds** use normal speed (instant refunds cost extra). A released authorisation arrives as a refund we didn't ask for and is recorded as `released`.
- **Testing:**
  - Use Razorpay's test cards, or the UPI IDs `success@razorpay` / `failure@razorpay`.
  - In test mode, a payment cancelled in the bank's window can count as a success, so test cancellations again in live mode before launch.

## Emails

Sent by the backend through Resend (`supabase/functions/_shared/emails/booking-*.ts`, en/hi/mr, in the booking's language):
- to the client: received, confirmed (Meet link), declined, cancelled;
- to the owners: new booking, client cancelled (in their profile's language).

They need the backend secret `RESEND_API_KEY`. Without it, bookings still work but no email is sent and nothing reports it, so check `npx supabase secrets list` first when an email doesn't arrive.

Until a sending domain is verified, Resend delivers only to the Resend account's own address. The owner's emails therefore work, but the client's need the domain step (`docs/supabase/SKILL.md`). The Google Calendar invitation with the Meet link is sent by Google itself, so it reaches clients regardless.

## Feature flag

`features.config.ts` → `booking` is on in preview builds (`NEXT_PUBLIC_SITE_ENV=preview`) and off in production until launch. When it is off, the consultation buttons open WhatsApp ("Book on WhatsApp") and `/book/*` returns 404. At launch, with live keys in place, set it to `true`.

## Not yet

- Reminders before sessions, review requests after them, and client self-service rescheduling. Today, "Ask to move it" goes to WhatsApp and Siddhesh moves it by hand (the dashboard, Phase 5, adds reschedule).
- Receipts as PDF in the account.
