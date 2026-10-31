---
name: vidhilikhit-section-booking
description: The booking page (/book/<slug>/) and booking status page (/book/status/?id=) in Vidhilikhit — the four-step flow, the time picker, filling in saved details, Razorpay Checkout and the hold countdown, the status card and timeline, and their content (book.json). Use before changing either page.
---

# Booking pages (page part)

Rules, states and payments: `docs/booking-payments/SKILL.md`. These are page parts with their own routes, like the consultation pages, not registry sections. Both pages are `noindex`, left out of the sitemap, and 404 while `features.booking` is off.

## Files

| Path | What |
|---|---|
| `src/app/[lang]/book/[slug]/page.tsx` | One page per consultation × language (`generateStaticParams`, `dynamicParams = false`) |
| `src/app/[lang]/book/status/page.tsx` | The status page; the booking id comes from `?id=` in the browser (static export) |
| `src/components/section/booking/booking.schema.ts` | `bookingSchema`: every word of both pages (`book.json` → `sections.booking`) |
| `BookingPage.tsx` | Server part: breadcrumbs, title, price, length, Google Meet and "charged only when confirmed" chips; then the flow |
| `BookingFlow.tsx` (+ `.lazy.tsx`) | The four steps, saved details, order + Checkout, hold countdown |
| `TimePicker.tsx` | Day strip (31 days, closed/full dimmed, "Today"/"Tomorrow") and that day's times by morning / afternoon / evening; the visitor's own time when abroad |
| `BookingSummary.tsx` | Sticky summary beside the steps on large screens |
| `BookingStatusPage.tsx`, `BookingStatusView.tsx` | Status card (refreshes every 6 s while waiting), details, payment line, timeline, actions |

## Flow behaviour

- **Steps:** one step is open at a time; finished steps fold into one line with "Change"; later steps show as greyed headers. Opening a step scrolls it into view and moves focus to its heading. "Continue" checks the step and shows what's missing.
- **Filled in from the device:**
  - `vl-birth-details` (the client's own birth details, as the tools save them);
  - Kundli Milan's pair for Match Making (or the client's own details on their side, using `Me.gender`);
  - `vl-booking-contact` (a guest's last contact details, saved when they create an order).
- **Filled in when signed in:** name and phone from the profile, and the account email. A note says the booking will appear in the account; guests get a "Sign in" link that returns here (`?next=`).
- **Paying:**
  - "Pay ₹…" creates the order, then opens Razorpay Checkout. Its `timeout` is the hold's remaining time.
  - If the window is closed: a countdown ("Your time is held for 08:42") and "Pay now" reuse the same order.
  - When the hold ends: back to step 1 with fresh times.
  - "Slot taken": back to step 1 with a message.
  - On success: verify, then go to the status page. The webhook covers a failed verify.
- **No times, or booking not set up:** a WhatsApp button with the consultation's message filled in.

## Content (`src/content/<lang>/book.json`)

- `meta`: `title` uses `{service}`.
- `sections.booking`:
  - `eyebrow`, `title`, `intro`, `steps`, `stepOf`, `change`, `next`;
  - `time`: picker labels, the zone note, `yourTime`, the empty and error states;
  - `details`: per `asks`, plus the optional note and `fromSaved`;
  - `contact`: the fields, errors, and the signed-in / guest notes;
  - `pay`: the reassurance points, the agree line with `{terms}` / `{refund}` links, the button, the hold texts, errors, and Checkout's description;
  - `summary`: the aside;
  - `statusMeta`;
  - `status`: titles and texts per booking status, `confirmBy`, timeline, payment lines, actions, `localTime`.

Edit all three languages; `npm test` checks each against `bookingSchema`.

## Design notes

- The page uses the site's tokens; the status card and summary header use the night-sky indigo band.
- On phones the day strip scrolls sideways inside its card. The flow's grid is `grid-cols-1` with `min-w-0`, so the strip can never widen the page.
- Times are buttons with `aria-pressed`, at least 44 px tall; dates and times use Western digits in every language.
