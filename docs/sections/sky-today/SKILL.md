---
name: vidhilikhit-section-sky-today
description: "Today in the Sky" on the homepage — the day's tithi, nakshatra, yoga, sunrise, sunset and Rahu Kaal for Pusad, refreshed in the browser.
---

# Today in the Sky (`sky-today`)

Files: `src/components/section/sky-today/` — `SkyToday.tsx` (server: calculates the build day's panchang for `astroConfig.defaultPlace`), `SkyTodayStrip.tsx` (client, via `SkyTodayStrip.lazy.tsx`).

## Content

| Field | Type | Notes |
|---|---|---|
| `title` | string | "Today in the Sky" |
| `placeLine` | string | "for {place}" — `{place}` is the town's first name part |
| `cta` | `{ label, href }` | Link to `/panchang/` |

Values (tithi, nakshatra, yoga, sunrise, sunset, Rahu Kaal) come from the engine; labels from `ui.json` → `tools.panchang`, names from `astro.json`.

## Behaviour

- The HTML carries the build day's values (search engines see real text). 300 ms after load the strip checks today's date at the place and, if it changed, loads the engine and recalculates.
- All six readings sit still on a night-sky panel (`brand-indigo`, gold icons, ivory values; the same in both themes), so nothing moves while it's read: two columns on phones, three from `md`, one row from `xl`. Times never break inside "4:23 pm".
