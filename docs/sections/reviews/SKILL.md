---
name: vidhilikhit-section-reviews
description: The reviews section — real client reviews only, featured quote or two moving rows, plus a WhatsApp invitation to share an experience; showcase and wall variants.
---

# Reviews (`reviews`)

Files: `src/components/section/reviews/`. Reviews come from `src/content/reviews.json` (`docs/catalogs/SKILL.md`).

## Content

`eyebrow?`, `title`, `subtitle?`, `cta?` (link to `/reviews/`), `share: { title, text, label }` (opens WhatsApp with `ui.json` → `booking.review`).

Variants:
- `showcase` (home, About): with **6+ reviews**, two rows drifting in opposite directions (CSS `animate-marquee`, pause on hover, doubled for a seamless loop); with fewer, one large featured quote beside the share card.
- `wall` (`/reviews/`): every review in masonry columns, share card last.

## Rules

No invented reviews, ratings or counts. Each quote carries `lang` so screen readers pronounce it correctly.
