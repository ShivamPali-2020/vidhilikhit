---
name: vidhilikhit-section-hero
description: The hero section of the Vidhilikhit homepage — its content fields, variants, animation approach and the Quick Kundli card.
---

# Hero section

Files: `src/components/section/hero/` (`Hero.tsx`, `hero.schema.ts`, `index.ts`).

## Content (`hero.schema.ts`)

| Field | Type | Notes |
|---|---|---|
| `eyebrow` | string, optional | Small pill above the title |
| `title` | string | The `<h1>` — one per page |
| `subtitle` | string | One or two sentences |
| `primaryCta` | `{ label, href }` | Main button |
| `secondaryCta` | `{ label, href }`, optional | Outline button |
| `highlights` | string[] (max 4) | Real trust facts only (e.g. "10+ years of practice") — never invented numbers |
| `quickKundli` | `{ title, text?, submit, note }`, optional | The Quick Kundli card beside the headline; shown only while feature `kundli` is on |

Variants: `default`.

## Behaviour

- Server Component (async only to load form labels when the card is shown).
- With `quickKundli`, the layout becomes two columns from `lg` (text left, card right); on phones the card follows the buttons. The card (`QuickKundliCard.tsx`, loaded through `QuickKundliCard.lazy.tsx`) asks for date, time and place, then opens `/kundli/#…` with the details in the URL hash; the Kundli tool reads the hash and shows the result straight away.
- Entrance is CSS (`motion-safe:animate-rise` with staggered delays; the `<h1>` uses `animate-settle`, a slide without fade, so it counts for LCP). Reduced-motion visitors see it still.
- Background ("Cosmic Lotus"): radial glow, `StarField`, the nine grahas on three gold rings (`components/common/art/GrahaOrbits.tsx` — CSS-only, each ring at its own speed, the outer ring with Rahu and Ketu turning backwards, Rahu and Ketu always opposite), and the logo mandala turning inside them. Planets are dimmer on phones where they cross the text. A chevron cue at the bottom.
- Graha colours come from `themeConfig.graha` (`bg-graha-surya` …).

Home content uses "Get your free Kundli" (`/kundli/`) as the secondary button.
