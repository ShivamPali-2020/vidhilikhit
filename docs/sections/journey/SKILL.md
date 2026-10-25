---
name: vidhilikhit-section-journey
description: The journey (how it works) section — 3 to 6 numbered steps joined by a constellation line that draws itself on scroll.
---

# Journey (`journey`)

Files: `src/components/section/journey/` — `Journey.tsx` (server), `JourneySteps.tsx` (client, Framer Motion).

## Content

`eyebrow?`, `title`, `subtitle?`, `steps: { title, text }[]` (3–6).

## Behaviour

- Desktop: stars alternate between two heights on a wave (SVG path, `pathLength` animation, `vectorEffect="non-scaling-stroke"`). Columns follow the step count (`md:grid-cols-3…6`) with no column gap so stars sit exactly on the wave.
- Phones: a vertical line grows down the left side (`scaleY`).
- Steps describe the current WhatsApp flow; update the wording when online booking (Phase 4) goes live.
