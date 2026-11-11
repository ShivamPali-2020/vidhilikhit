---
name: vidhilikhit-section-review-form
description: The review form section on /review/ - past clients share their experience in their own words, with consent; reviews wait for approval in the dashboard. Fields, link prefill, booking reference, spam guards.
---

# Review form (`review-form`)

Files: `src/components/section/review-form/` (`ReviewForm.tsx` server part with the consultation names, `ReviewFormCard.tsx` the client form). Page: `/[lang]/review/` (`src/config/pages/review.config.ts`: a plain `page-hero` and this section; content `src/content/<lang>/review.json`; kept out of search results and the sitemap; 404 while the `reviews` feature is off). The reviews section's "Share your experience" button opens it.

## Content

The card's `title`; each field's label and hint (`name`, `nameHint`, `place`, `service`, `servicePlaceholder`, `text`, `textPlaceholder`, `textHint`, `reference`, `referenceHint`, `email`, `emailHint`, and the social account: `social`, `socialNetwork`, `socialHandle`, `socialHandleHint`, `socialPublic`, `socialPublicHint`, `socialInvalid`), `consent`, `submit` / `sending`, the problems (`required`, `tooShort`, `consentRequired`, `error`, `busy`), the thank-you (`thanksTitle` with `{name}`, `thanksText`, `again`, `home`), and `promise`: up to four lines in the indigo card beside the form (what happens to a review).

## Behaviour

- Name (as it should be shown), town, consultation (optional), the client's words (20–1,500 characters, any language), booking reference and email (both optional; the email is private), their social account (optional: the network and username; an @username or a pasted profile link is cleaned and shown back as "Instagram · @asha.patil"; then **Show it with my review**, unticked, appears; one that isn't a username stops the form with a hint), and a consent box that must be ticked.
- A link can fill it in: `?name=…&for=<consultation slug>&ref=<booking reference>` (the dashboard's "Ask for a review" on a finished booking builds it).
- It calls `submit_review()` in Supabase (supabase-js, no backend). The review waits as **pending** in the dashboard. A reference that matches a real booking links it (the review then shows "Booked a consultation"). The page's language is saved as the review's.
- Spam: a hidden field bots fill (they get the thank-you, nothing is saved); the database ignores the same words twice in a day and stops taking new reviews while 300 wait (the form then says to try tomorrow).
- After sending: a thank-you with a gold check that springs in, "Write another review" and "Back to the home page".

## Rules

Reviews show only once approved, only in the client's words, and only with their consent. No ratings or star counts.
