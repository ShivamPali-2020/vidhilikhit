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
- Entrance animation is CSS (`motion-safe:animate-rise` with staggered delays) so the hero is visible before JavaScript loads (good LCP). Reduced-motion visitors see it without movement.
- Background: radial glow, `StarField`, and the logo mandala very large and faint, turning (`animate-orbit-slower`). Gold in both themes.

## Phase 1 ("Cosmic Lotus", docs/PLAN.md §6.1)

Nine grahas orbiting on gold rings, gentle parallax, a glass **Quick Kundli** card, and CTAs to booking and the free Kundli once those features are on. Keep the content schema backward-compatible (add optional fields).
