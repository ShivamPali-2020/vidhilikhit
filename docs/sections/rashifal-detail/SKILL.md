---
name: vidhilikhit-section-rashifal-detail
description: One rashi's Rashifal page (/horoscope/<period>/<rashi>/) — route, content file, live refresh.
---

# Rashifal reading page

Route: `src/app/[lang]/horoscope/[period]/[rashi]/page.tsx` — 4 periods × 12 rashis × 3 languages, slugs from `horoscope.config.ts` (`mesh` … `meen`). Components: `src/components/section/rashifal-detail/` (`RashifalDetail.tsx`, `LiveReading.tsx`, `rashifal-detail.schema.ts`).

## Content (`horoscope-rashi.json` → `sections.reading`)

| Field | Notes |
|---|---|
| `titles.{period}` | `<h1>`, e.g. "{rashi} Rashifal Today" |
| `metaTitles.{period}`, `metaDescriptions.{period}` | SEO; `{rashi}`, `{western}` filled |
| `basedOn` | Note under the reading |
| `personal` | `{ title, text, label, href }` booking card |

`sections.ask` is a normal `final-cta` rendered after the reading (`horoscopeRashiPageConfig`). The reading section is validated in the page (build fails on bad content) and in the content tests.

## Behaviour

Hero with glyph, period links (`aria-current`), the reading (paragraphs, meters with lines, lucky colour and number), and a sidebar with the booking card, links to the other rashis and "Don't know your rashi?", which opens Find my rashi on the hub (`/horoscope/#find-rashi`). Baked at build; `LiveReading` recalculates when the build is older than the period.
