---
name: vidhilikhit-section-reviews
description: The reviews section - real client reviews only (approved in the dashboard), in a calm card grid (a swipe row on phones), plus an invitation to share an experience on the review page; showcase and wall variants, and sample placeholders that never reach production.
---

# Reviews (`reviews`)

Files: `src/components/section/reviews/` (`Reviews.tsx`, a Server Component - no client JavaScript). Reviews are the ones approved in the dashboard (fetched before the build), or `src/content/reviews.json` until any are (`docs/catalogs/SKILL.md`).

## Content

`eyebrow?`, `title`, `subtitle?`, `promise?` (honesty line with a shield icon), `cta?` (link to `/reviews/`), `share: { title, text, label }` (opens the review page, `/review/`, `docs/sections/review-form/SKILL.md`).

Variants (same layout, different number of reviews):
- `showcase` (home, About): the first **6** reviews and the "Read all reviews" link.
- `wall` (`/reviews/`): every review.

## Layout

Kept deliberately calm, because it has to read as trustworthy: nothing moves on its own.

- Cards in a grid whose rows end level (2 columns from `md`, 3 from `lg`); on phones a horizontal row with scroll snapping and the next card peeking in (the row is focusable so keyboards can scroll it). Cards rise in once, one after another, as the grid scrolls into view (`StaggerGroup`), and lift slightly on hover.
- Card: gold quote icon (and "Booked a consultation", `ui.json` → `reviews.booked`, when the client's booking reference matched), the client's words (an optional `highlight` phrase, copied exactly from the text and validated, gets a soft gold highlighter), then the initial in an indigo circle (no photos), name, consultation and town when known, their social account when they agreed to show it ("Instagram · @asha.patil", a `nofollow ugc` link), and a pill with the language the review is written in.
- Reviews longer than `LONG_REVIEW` (140 characters, about four lines) start clamped to four lines with "Read more" / "Show less" (`ui.json` → `reviews`), done with a visually hidden checkbox and `peer-checked:` - no JavaScript. Shorter reviews are never clamped. This keeps the cards in a row close in height (masonry columns looked uneven).
- Under the grid, one bar: the share invitation text, "Read all reviews" (when `cta` is set) and "Share your experience" (the review page); then the `promise` line.

## Sample placeholders

A review with `"sample": true` shows a dashed "Sample" badge (`ui.json` → `reviews.sample`), hides the `promise` line while any sample is on show, and is dropped by `getReviews()` in production builds (`NEXT_PUBLIC_SITE_ENV=production`; tested in `content.test.ts`). The `sample-*` entries in `reviews.json` are layout placeholders to replace with real reviews.

## Rules

No invented reviews, ratings or counts on the live site. Placeholders must carry `"sample": true` - never drop the flag to make one look real. Each quote carries `lang` so screen readers pronounce it correctly. `highlight` only marks words the client wrote; never reword a review.
