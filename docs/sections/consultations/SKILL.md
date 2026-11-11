---
name: vidhilikhit-section-consultations
description: The consultations section - filterable price cards from the services catalog, What-you-get reveal, WhatsApp booking; carousel and grid variants.
---

# Consultations (`consultations`)

Files: `src/components/section/consultations/` - `Consultations.tsx` (server: loads catalog, formats prices, builds booking links), `ConsultationExplorer.tsx` (client: filter chips + list), `ConsultationCard.tsx` (client: card with "What you get" reveal), `types.ts`.

## Content

| Field | Type | Notes |
|---|---|---|
| `pageTitle` | boolean (default `false`) | The section opens the page (`/services/`, which has no page hero): the title is the page's `<h1>` with a CSS entrance, the spacing is tight, chips line up with the title, and the cards come in at once, so a phone shows the title, the chips and the first consultation on the first screen |
| `eyebrow`, `title`, `subtitle` | string | Heading block |
| `showFilters` | boolean (default `true`) | Life-area chips (only areas with ≥1 consultation are offered) |
| `limit` | number, optional | Cards shown under "All" (home uses 6); filters always show every match |
| `cta` | `{ label, href }`, optional | Button under the cards |

The consultations themselves come from the services catalog (`docs/catalogs/SKILL.md`).

Variants: `carousel` (home: on phones every consultation as a compact menu, `ConsultationMenu.tsx`; a grid of cards from `md`), `grid` (grid everywhere; `/services/`).

## Behaviour

- Choosing a chip re-mounts the list so matching cards stagger in again (`aria-pressed` on chips).
- Elsewhere the cards come in when any part of the list is on screen (a share of nine cards stacked on a phone could never be on screen at once, which left the list blank).
- "Book" opens WhatsApp with a ready message until feature `booking` is on, then `/book/<slug>/`.
- Featured consultation (`featured: true` in config) gets a gold badge and border.
- While an offer covers a consultation, `OfferBadge` shows what it saves ("20% off", or "20% off with code DIWALI" for a banner code) on the card's top edge, right, and in the phone row beside its length (`docs/offers/SKILL.md`).
- **Phones on home (`ConsultationMenu`)**: every consultation (the `limit` is only for the cards), each a short row: icon, name, price (the sale price beside the crossed-out one during a sale), length, Featured, and the summary in two lines. Tapping a row (anywhere on it; the name is the button, `aria-expanded`) opens the full summary, What you get and Details / Book; one row is open at a time, and it turns the icon to the primary colour.

## Bands (grid layout, every consultation showing)

On `/services/` with the "All" chip selected the page reads in bands, in order: **Single consultations** → **Packages** (combos) → **Subscriptions** (plans, Phase B). Which bands show, and whether the singles band needs its heading, is the pure `sectionLayout({ singles, combos, plans })` in `src/lib/catalog/consultation-sections.ts` (tested).

- A band shows **only when it has items** - no combos, no Packages band; no shown plans, no Subscriptions band.
- The **"Single consultations" heading** shows only when another band sits below it; on its own the singles need no label.
- The **Packages** band is a highlighted gold/indigo card (`Layers` seal, `combo.packages`/`packagesText`). Its cards are **one column on phones** (a vertical stack like the singles - no sideways scroll) and a 2-/3-column grid from `sm`.
- Choosing a specific chip (a life area, or "Combos") drops the bands and shows just those cards in a plain grid.
