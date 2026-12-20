---
name: vidhilikhit-section-rashifal-wheel
description: The homepage Rashifal wheel - twelve glyphs on a turning ring, today/tomorrow readings with meters and lucky colour, remembered rashi.
---

# Rashifal wheel (`rashifal-wheel`)

On the home page right after the hero and Today in the Sky (moved up in December 2026: Rashifal is what brings most visitors).

Files: `src/components/section/rashifal-wheel/` - `RashifalWheel.tsx` (server: builds today's and tomorrow's readings), `RashifalWheelView.tsx` (client, via `.lazy.tsx`).

## Content

| Field | Type | Notes |
|---|---|---|
| `eyebrow`, `title`, `subtitle` | string | Heading block |
| `cta` | `{ label, href }` | Link to the hub (`/horoscope/`) |

Readings come from the Rashifal generator (`docs/astro-engine/SKILL.md` → Rashifal); labels from `ui.json` → `horoscope`.

## Behaviour

- From `md`: a ring of twelve glyph buttons (`role="group"`, `aria-pressed`); choosing one springs the ring the short way round until it is at the top. Phones: a swipeable chip row.
- Panel: Today/Tomorrow toggle, opening paragraph, four meters, lucky colour and number, link to the full reading.
- The choice is remembered in `localStorage` (`vl-rashi`, wrapped in try/catch). Before any choice, the visitor starts on their own rashi: the one found with "Find my rashi" (`vl-my-rashi`), else a signed-in profile's Moon sign (`Me.moonSign`).
- Until their rashi is known, a "Don't know your rashi?" link under the panel opens the finder (`/horoscope/#find-rashi`).
- Baked readings are refreshed in the browser when the build is older than today (`useLiveRashifal`).
