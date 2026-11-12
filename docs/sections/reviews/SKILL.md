---
name: vidhilikhit-section-reviews
description: The reviews section - real client reviews only (approved in the dashboard), in a calm card grid (a swipe row on phones), plus an invitation to share an experience on the review page; showcase and wall variants, and sample placeholders that never reach production.
---

# Reviews (`reviews`)

Files: `src/components/section/reviews/` (`Reviews.tsx` Server Component, `ReviewCard.tsx`, and `ReviewsWall.tsx` for progressive reveal on `wall`). Reviews are the ones approved in the dashboard (fetched before the build), or `src/content/reviews.json` until any are (`docs/catalogs/SKILL.md`).

## Content

`eyebrow?`, `title`, `subtitle?`, `promise?` (honesty line with a shield icon), `cta?` (link to `/reviews/`), `share: { title, text, label }` (opens the review page, `/review/`, `docs/sections/review-form/SKILL.md`).

Variants (same layout, different number of reviews):
- `showcase` (home, About): a featured story plus the next **6** reviews and the "Read all reviews" link (`SHOWCASE_LIMIT` = 7).
- `wall` (`/reviews/`): every review, revealed progressively by `ReviewsWall` (**12** in the initial SSR/SSG wall + **12** per "Show N more" click via `ui.json` → `reviews.showMore` / `showing`).

## Layout

Premium and editorial, but still calm because it has to read as trustworthy: nothing moves on its own, and there are no ratings or star counts.

- **Featured story** at the top: the first review as a large pull-quote on a soft gold wash, with an oversized quote mark and a "Featured story" chip (`ui.json` → `reviews.featured`).
- Under it, the rest as an **editorial masonry** that lets long stories breathe (CSS columns, `md:columns-2 lg:columns-3`, `break-inside-avoid`, no clamping); on phones a focusable horizontal row with scroll snapping and the next card peeking in.
- An honest count under the heading when the reviews are real (no samples): `ui.json` → `reviews.count`, e.g. "N stories from real clients". Never shown while a sample is on display.
- Card / featured: quote icon (and "Booked a consultation", `ui.json` → `reviews.booked`, when the client's booking reference matched), the client's words rendered by **`RichReview`** (see below), then the initial in a gold-ringed indigo circle (no photos), name, consultation and town when known, their social account when they agreed to show it ("Instagram · @asha.patil", a `nofollow ugc` link), and a pill with the language the review is written in.
- Under the wall, one bar: the share invitation, "Read all reviews" (when `cta` is set) and "Share your experience" (the review page); then the `promise` line.

## Formatting (`RichReview`)

A review's `text` may carry a small, safe Markdown subset, parsed by `src/lib/reviews/rich-text.ts` (`parseReviewBlocks`) and rendered by `src/components/common/reviews/RichReview.tsx` as real React elements - never `dangerouslySetInnerHTML`, so review text can't inject markup. Supported: blank-line paragraphs, single line breaks, `- ` / `• ` bullet lists, `**bold**`, `*italic*` / `_italic_`; the `highlights` phrases (up to six, each copied exactly from the text) get the gold marker (`markSegments` finds them left to right, never overlapping). The same component renders the dashboard preview, so a review reads identically in both. The team adds light formatting in the dashboard editor (`reviews.edit.formatHint`); clients submit plain words.

## Sample placeholders

A review with `"sample": true` shows a dashed "Sample" badge (`ui.json` → `reviews.sample`), hides the `promise` line while any sample is on show, and is dropped by `getReviews()` in production builds (`NEXT_PUBLIC_SITE_ENV=production`; tested in `content.test.ts`). The `sample-*` entries in `reviews.json` are layout placeholders to replace with real reviews.

## Rules

No invented reviews, ratings or counts on the live site. Placeholders must carry `"sample": true` - never drop the flag to make one look real. Each quote carries `lang` so screen readers pronounce it correctly. `highlights` only mark words the client wrote (the app validates each is copied exactly from the text); never reword a review.
