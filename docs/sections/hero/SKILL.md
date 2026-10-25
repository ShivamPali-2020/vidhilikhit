---
name: vidhilikhit-section-hero
description: The hero section of the Vidhilikhit homepage — its content fields, variants, animation approach and Phase 1 plans.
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

Variants: `default`.

## Behaviour

- Server Component; no client JavaScript of its own.
- Entrance is CSS (`motion-safe:animate-rise` with staggered delays; the `<h1>` uses `animate-settle`, a slide without fade, so it counts for LCP). Reduced-motion visitors see it still.
- Background ("Cosmic Lotus"): radial glow, `StarField`, the nine grahas on three gold rings (`components/common/art/GrahaOrbits.tsx` — CSS-only, each ring at its own speed, the outer ring with Rahu and Ketu turning backwards, Rahu and Ketu always opposite), and the logo mandala turning inside them. Planets are dimmer on phones where they cross the text. A chevron cue at the bottom.
- Graha colours come from `themeConfig.graha` (`bg-graha-surya` …).

## Phase 2

Quick Kundli card (name, date, time, place → results) and a "Get free Kundli" secondary button. Keep the content schema backward-compatible (add optional fields).
