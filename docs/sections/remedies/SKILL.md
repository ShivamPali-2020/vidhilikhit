---
name: vidhilikhit-section-remedies
description: The remedies section — six remedy traditions with sacred-geometry art; teaser flip cards and full alternating panels linked to consultations.
---

# Remedies (`remedies`)

Files: `src/components/section/remedies/` — `Remedies.tsx` (server), `RemedyFlipCard.tsx` (client). Art: `components/common/art/RemedyArt.tsx` (one SVG per remedy, `currentColor`). Data: remedies catalog (`docs/catalogs/SKILL.md`).

## Content

`eyebrow?`, `title`, `subtitle?`, `cta?`.

Variants:
- `teaser` (home): cards that turn over (3D flip) to show the description and the consultation where the remedy is prescribed. Swipeable row on phones, grid from `sm`. The hidden face is `inert`; reduced motion switches without turning.
- `full` (`/remedies/`): one panel per remedy (art alternates sides), practices checklist and a link card to the related consultation with price and length. Each panel has `id="<remedy>"` for deep links (`/remedies/#mantra`).
