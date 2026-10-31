---
name: vidhilikhit-section-journey
description: The journey (how it works) section — 3 to 6 simple step cards in a row joined by arrows, the last one picked out in indigo, with a gentle entrance and small loops.
---

# Journey (`journey`)

Files: `src/components/section/journey/` — `Journey.tsx` (server), `JourneySteps.tsx` (client, Framer Motion).

## Content

`eyebrow?`, `title`, `subtitle?`, `steps: { icon?, title, text }[]` (3–6). `icon` is one of `choose`, `details`, `payment`, `calendar`, `meet`, `remedies` (`journeyIcons`, mapped to Lucide icons in `JourneySteps.tsx`); without one, the tile shows the step number.

## Behaviour

- Kept deliberately simple, so the steps read at a glance. The owner turned down a scroll-filled path and a stacking card deck as too busy, so don't add scroll-linked effects here.
- Each step is a card: a gold icon tile, the title, one line of text and an outlined step number in the corner. The last step (what the client takes home) is picked out in night-sky indigo (`brand` colours, the same in both themes).
- Desktop (`lg`): one row (`lg:grid-cols-3…6`), with a small arrow over each gap. Below `lg`: a single column (max `2xl` wide), with a dotted line under the icons joining the cards.
- Motion stays gentle and is never tied to scrolling:
  - **Entrance, once:** the cards rise one after another (the shared `riseVariants` / `staggerVariants`). Each icon springs in with a small turn, the number slides in, and then the arrows slide in (on phones, the dotted lines grow down).
  - **Loops (`motion-safe:` only):** the arrows lean right in a slow left-to-right wave (`nudge`, with the delay written inside each arrow's animation value), a gold ring breathes from the last step's icon (`halo`), and a soft sheen crosses the last card (`shimmer`).
  - **Hover:** a card lifts and its icon tilts. The icon has two layers, because Framer Motion's inline transform would override a CSS hover transform on the same element.
  - **Reduced motion:** the loops are off and the entrance only fades (`MotionProvider`).
- Steps describe the current WhatsApp flow; update the wording when online booking (Phase 4) goes live.
