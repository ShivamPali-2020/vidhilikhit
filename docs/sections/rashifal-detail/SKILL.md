---
name: vidhilikhit-section-rashifal-detail
description: One rashi's Rashifal page (/horoscope/<period>/<rashi>/) - route, content file, live refresh.
---

# Rashifal reading page

Route: `src/app/[lang]/horoscope/[period]/[rashi]/page.tsx` - 4 periods × 12 rashis × 3 languages, slugs from `horoscope.config.ts` (`mesh` … `meen`). Components: `src/components/section/rashifal-detail/` (`RashifalDetail.tsx`, `LiveReading.tsx`, `rashifal-detail.schema.ts`).

## Content (`horoscope-rashi.json` → `sections.reading`)

| Field | Notes |
|---|---|
| `titles.{period}` | `<h1>`, e.g. "{rashi} Rashifal Today" |
| `metaTitles.{period}`, `metaDescriptions.{period}` | SEO; `{rashi}`, `{western}` filled |
| `basedOn` | Note under the reading |
| `personal` | `{ title, text, label, href }` booking card |

`sections.ask` is a normal `final-cta` rendered after the reading (`horoscopeRashiPageConfig`). The reading section is validated in the page (build fails on bad content) and in the content tests.

## Behaviour

Hero with glyph, period links (`PeriodNav.tsx`: the four periods plus a chip for this year and next ("Year 2026", "Year 2027") to the yearly pages; `aria-current`), the reading (paragraphs, meters with lines, lucky colour and number), one quiet ask link under it ("This reading is for every {rashi}. For your own chart, ask Siddhesh": WhatsApp with the rashi and period, noted as `asked` for Rashifal; `ui.json` → `tools.ask.rashifal`, docs/sections/kundli-tool/SKILL.md → Nudges) and the corner card once they've scrolled past it (`RashifalNudge.tsx`), and a sidebar with the booking card, links to the other rashis and "Don't know your rashi?", which opens Find my rashi on the hub (`/horoscope/#find-rashi`). Baked at build; `LiveReading` recalculates when the build is older than the period.

## The year pages (`/horoscope/<year>/<rashi>/`, this year and next)

The same route: when `[period]` is the year (`isRashifalYear()`), `year-page.tsx` renders `src/components/section/rashifal-year/RashifalYear.tsx` (server only; words `horoscope-year.json` → `sections.reading`, `rashifal-year.schema.ts`; `sections.ask` after it, `horoscopeYearPageConfig`). Hero and `PeriodNav current="year"`; the bold lead and overview (engine only, nothing from the dashboard); the year's big transits (Jupiter, Saturn, Rahu and Ketu, each stay with dates and its house's sentence), stations, Sade Sati / Dhaiya, the four areas (`AreaMeters`), best and careful months, lucky colour and number, how it's made, the ask line and corner card (as on the daily pages; its WhatsApp message names "Year 2027"), the questions; aside: the booking card and the other rashis' years. No live refresh (the year doesn't change). Engine: docs/astro-engine/SKILL.md → The year; SEO: docs/seo/SKILL.md → Rashifal of the year.
