---
name: vidhilikhit-booking-payments
description: Planned consultation booking and Razorpay payment flow for Vidhilikhit — booking states, slot holds, approval by Siddhesh, Google Meet, test vs live keys. Use before touching booking or payment code.
---

# Booking and payments — planned (Phase 4)

Not built yet. Design: docs/PLAN.md §8.

- States: `held → awaiting_approval → confirmed → completed | no_show`; `awaiting_approval → declined → refund_pending → refunded`; `confirmed → rescheduled`; `held → expired`. Every change logged in `booking_events`.
- Slot hold 10 minutes during payment; unapproved bookings auto-declined 2 h before the slot; refunds done by hand in Razorpay and marked in the dashboard.
- Razorpay: developer's **test** account now (keys in Supabase secrets only), Siddhesh's live account at launch. Webhook is the source of truth (signature-verified).
- Confirm → Google Calendar event with Meet link; emails via Resend HTTP API.
- Test cards / UPI: see docs/PLAN.md and Razorpay's test-card docs. In test mode a cancelled payment counts as success — test cancellations in live mode.

Fill this skill in when Phase 4 starts.
