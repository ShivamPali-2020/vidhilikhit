---
name: vidhilikhit-section-rashifal-hub
description: The Rashifal hub grid - twelve rashi cards with period tabs, baked at build time and refreshed in the browser.
---

# Rashifal hub (`rashifal-hub`)

Files: `src/components/section/rashifal-hub/` - `RashifalHub.tsx` (server: summaries for all four periods), `RashifalHubView.tsx` (client, via `.lazy.tsx`); cards are `components/common/astro/rashifal/RashifalCard.tsx`.

## Content

| Field | Type | Notes |
|---|---|---|
| `title`, `subtitle` | string | Heading (the page `<h1>` is in its page hero) |
| `note` | string | How readings are made (under the grid) |

## Behaviour

**Find my rashi** (`components/common/astro/rashifal/FindRashi.tsx`, `id="find-rashi"`, above the tabs; words in `ui.json` → `horoscope.find`): the Moon sign from date, time and place of birth (`findMoonRashi` in `src/lib/astro/rashi-finder.ts`, loaded on submit). "I don't know my birth time" checks the whole day: the Moon changes sign about every 2½ days, so it may give two rashis with the time the Moon moved on ("Vrishchik: born before 7:06 PM" / "Dhanu: born after…"), and the visitor picks. The result is remembered on this device (`rememberRashi`, `localStorage` → `vl-my-rashi`, `src/lib/account/my-rashi.ts`), signed in or not. Once known (found, or a signed-in profile's Moon sign), the card shows "Your rashi is …" with today's reading, "Not right? Find again" and Forget. The rashi pages and the home wheel link here (`/horoscope/#find-rashi`, `horoscope.dontKnow`).

Under the grid, a card per year (this year and next, `rashifalYears`) links the 12 rashis' yearly pages (`/horoscope/<year>/<rashi>/`; `ui.json` → `horoscope.yearHub` `{ title, text }` with `{year}`).

Tabs Today · Tomorrow · This week · This month switch the grid (each period's grid is keyed, so it refreshes independently). Cards show glyph, name, opening lines, four meters and link to `/horoscope/<period>/<rashi>/`. The visitor's own rashi gets a gold ring and a "Your rashi" badge (`ui.json` → `horoscope.yourRashi`, from `useMyRashi`: the one found here, else a signed-in profile's).
