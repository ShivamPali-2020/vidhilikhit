---
name: vidhilikhit-section-rashifal-hub
description: The Rashifal hub grid — twelve rashi cards with period tabs, baked at build time and refreshed in the browser.
---

# Rashifal hub (`rashifal-hub`)

Files: `src/components/section/rashifal-hub/` — `RashifalHub.tsx` (server: summaries for all four periods), `RashifalHubView.tsx` (client, via `.lazy.tsx`); cards are `components/common/astro/rashifal/RashifalCard.tsx`.

## Content

| Field | Type | Notes |
|---|---|---|
| `title`, `subtitle` | string | Heading (the page `<h1>` is in its page hero) |
| `note` | string | How readings are made (under the grid) |

## Behaviour

Tabs Today · Tomorrow · This week · This month switch the grid (each period's grid is keyed, so it refreshes independently). Cards show glyph, name, opening lines, four meters and link to `/horoscope/<period>/<rashi>/`. A signed-in visitor's own rashi gets a gold ring and a "Your rashi" badge (`ui.json` → `horoscope.yourRashi`, from `useMe`).
