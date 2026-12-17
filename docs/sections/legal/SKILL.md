---
name: vidhilikhit-section-legal
description: The legal section for policy pages - last-updated date, sticky contents list and numbered sections.
---

# Legal (`legal`)

Files: `src/components/section/legal/`. Used by `/privacy/`, `/terms/`, `/refund-policy/`, `/disclaimer/` (layout `src/config/pages/legal.config.ts`).

## Content

`updated` (`YYYY-MM-DD`), `updatedLabel`, `contentsLabel`, `intro?`, `sections: { heading, paragraphs[], list[] }[]`.

A test checks every language has the same number of sections. Change `updated` whenever the text changes.

## Status

The policy texts were first written from the agreed decisions (auto-decline 2 h before an unconfirmed slot → full refund; manual refunds). Cancellations: 24 h or more before → full refund; under 24 h → no refund but one free reschedule; no-show → no refund. Jurisdiction: Yavatmal district.

**Terms of Service expanded 2026-12-17** (en/hi/mr) to match what the site enforces: using the website, accounts (sign-in, accounts the team makes, closing one by email), consultations and combos, booking and confirmation (a request; charged at once online, refunded in full if not taken; WhatsApp when online booking is off), prices and payments (the price shown when paying; direct payments), offers and codes (one per booking, limits, no cash value, free requests still confirmed), plans and credits (validity, credit held while waiting, cancel returns it, a no-show uses it, unused credits end, personal to the email, a snapshot), free tools and PDFs, reviews (approved first, small edits, social handle only by choice), emails and messages, liability ("as is"), and changes to the terms. **Plan refunds** (decided 2026-12-17): full refund within 7 days of buying if no credit used, else none; unused credits aren't refunded; free plans aren't refundable. The Refund policy has the same rules in its own section. When a rule in code changes (offers, credits, cancellations), change these pages and their `updated` date with it. Siddhesh should read them once.
