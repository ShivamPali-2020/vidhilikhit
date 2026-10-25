---
name: vidhilikhit-section-consultations
description: The consultations section — filterable price cards from the services catalog, What-you-get reveal, WhatsApp booking; carousel and grid variants.
---

# Consultations (`consultations`)

Files: `src/components/section/consultations/` — `Consultations.tsx` (server: loads catalog, formats prices, builds booking links), `ConsultationExplorer.tsx` (client: filter chips + list), `ConsultationCard.tsx` (client: card with "What you get" reveal), `types.ts`.

## Content

| Field | Type | Notes |
|---|---|---|
| `eyebrow`, `title`, `subtitle` | string | Heading block |
| `showFilters` | boolean (default `true`) | Life-area chips (only areas with ≥1 consultation are offered) |
| `limit` | number, optional | Cards shown under "All" (home uses 6); filters always show every match |
| `cta` | `{ label, href }`, optional | Button under the cards |

The consultations themselves come from the services catalog (`docs/catalogs/SKILL.md`).

Variants: `carousel` (swipeable snapping row on phones, grid from `md`; home), `grid` (grid everywhere; `/services/`).

## Behaviour

- Choosing a chip re-mounts the list so matching cards stagger in again (`aria-pressed` on chips).
- "Book" opens WhatsApp with a ready message until feature `booking` is on, then `/book/<slug>/`.
- Featured consultation (`featured: true` in config) gets a gold badge and border.
