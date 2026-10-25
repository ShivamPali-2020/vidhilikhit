---
name: vidhilikhit-astro-engine
description: Vidhilikhit's in-house Vedic astrology engine (src/lib/astro) and the free tools built on it — kundli, dasha, Manglik, Ashtakoota milan, panchang, Rashifal generator, birth places, PDFs — with its accuracy rules and reference tests. Use before changing any astrology calculation or tool.
---

# Astro engine and free tools

Pure TypeScript in `src/lib/astro/`, built on `astronomy-engine` (MIT). Runs in the browser (loaded only when a tool calculates) and at build time; no network calls, no paid API, not Swiss Ephemeris (AGPL). Types: `src/types/astro.ts` (self-contained, so the backend can import it) and `src/types/rashifal.ts`. Settings: `src/config/astro.config.ts`.

## Conventions

- **Zodiac:** sidereal, **Lahiri** ayanamsa = 23.245524743° on 1956-09-22 0h UT carried by the IAU 2006 precession; positions are apparent (true equinox), so the displayed ayanamsa includes nutation (`positions.ts`).
- **Indexes are 0-based:** signs 0 = Mesh/Aries … 11 = Meen; nakshatras 0 = Ashwini … 26 = Revati; weekdays 0 = Sunday. Houses are 1–12.
- **Houses:** whole sign from the lagna. **Navamsa:** `floor(λ / 3°20′) mod 12`.
- **Rahu/Ketu:** mean node by default (`astroConfig.nodeType`; `"true"` = osculating node). Always shown retrograde.
- **Time:** birth wall-clock time + IANA zone → UTC with the browser's own tz database (`time.ts`), so historical offsets (India 1942–45 +6:30, DST abroad) are right. Rashifal days, weeks (Mon–Sun) and months use IST.
- **Dasha:** Vimshottari from the Moon's nakshatra; year = 365.25 days (`astroConfig.dashaYearDays`).
- **Manglik:** houses 1, 4, 7, 8, 12 from the lagna only (`astroConfig.manglik`, the shloka "लग्ने व्यये च पाताले जामित्रे चाष्टमे कुजे"). The wider 6-house, three-point rule flagged ~89% of charts as some kind of Manglik, so it is opt-in. The wording in `ui.json` → `tools.manglik` and `manglik.json` states the rule; change it with the config.
- **Safe lookups:** the project uses `noUncheckedIndexedAccess`; index fixed tables with `at(list, i)` (`src/lib/utils/at.ts`), find grahas with `grahaOf(planets, id)`.

## Modules

| File | What |
|---|---|
| `positions.ts` | Sidereal longitudes, daily motion, ayanamsa, ascendant |
| `zodiac.ts` | Sign/nakshatra/pada/navamsa, lords, dignities, friendships, combustion orbs |
| `kundli.ts` | `calculateKundli(birth)` → full `Kundli` (planets, lagna, dasha, Manglik, attributes, panchang at birth) |
| `dasha.ts` | `vimshottari()`, `activePeriod()` |
| `manglik.ts` | Mars in a Manglik house — rule in `astroConfig.manglik`, default the classic 1/4/7/8/12 from the lagna; the 2nd house and counting from the Moon/Venus ("mild" when only from them) are options. Cancellations (own/exalted, harmless sign for the house, Jupiter with or aspecting Mars) make it "cancelled", shown as no dosha |
| `milan.ts` | `ashtakoota(groom, bride)` and the koota tables (onlinejyotish.com / common North Indian practice); Nadi and Bhakoot exceptions are reported, not added to the score |
| `panchang.ts` | `calculatePanchang(date, place)`: limbs from sunrise to next sunrise with end times, sunrise/sunset (upper limb + refraction), moonrise, Amanta + Purnimanta month, adhika, Shaka/Vikram, Rahu Kaal, Yamaganda, Gulika, Abhijit |
| `rashifal.ts`, `rashifal-periods.ts`, `rashifal-words.ts` | Generator (below) |
| `rashifal-build.ts` / `rashifal-live.ts` | Build-time readings (cached per period and language) / in-browser refresh |
| `places.ts` | Birth-place search over `public/data/places-v1.json` |
| `birth-link.ts` | Birth details ↔ URL hash (`n d t p la lo z`, with a prefix for two people) |
| `names.ts` | Tithi/paksha/month display names |

## Accuracy

`positions.test.ts` checks 50 reference charts (1930–2035, 18 places from Kanyakumari to Oslo and Sydney) against Swiss Ephemeris output saved in `__fixtures__/reference-charts.json` (generated once offline as an oracle; the numbers are data, no AGPL code is used). Tolerances: planets 30″ (actual worst ≈ 11″), ascendant 10″ (≈ 0.2″), ayanamsa 1″, mean node 2″, true node 60″ (≈ 25″). `panchang.test.ts` checks sunrise/sunset within 60 s and tithi, nakshatra and yoga at sunrise for 16 dates, plus Diwali 2026 (Ashwin, Shaka 1948) and the 2026 Adhika Jyeshtha. Change a convention → these must still pass.

The Kundli shows a note when the Moon is within 1° of a nakshatra edge (birth-time sensitivity).

## Rashifal generator

All twelve readings for a period come from one "sky" (`rashifalSky`): the Moon's sign each day at noon IST, the day's nakshatra, every graha's sign, and sign changes and stations found by daily sampling plus bisection.

| Period | Text from | Meters from |
|---|---|---|
| Today / Tomorrow | Moon's house from the rashi (2 wordings each), the day's nakshatra note, the weekday's tip | Moon's house per area, nudged by Jupiter, Saturn, Venus and Mars houses |
| Weekly | Monday's Moon house, up to 3 best days and the hard days, sign changes and stations | Average over the week |
| Monthly | Sun's house (and its mid-month shift), Jupiter, Saturn and Rahu houses, sign changes and stations | The Sun's two houses |

Meters run 2–5 (never a frightening 1). Lucky colour and number come from the rashi lord, the day lord and the Moon-sign lord (`horoscope.config.ts`). Every choice is a hash of period + date + rashi, so text never changes on refresh, and tomorrow's reading equals the next day's "today". Words: `src/content/<lang>/rashifal.json` (schema in `src/lib/content/astro-schemas.ts`; parity tested). Event dates show day and month only (a Hindi short weekday "शनि" would read as Saturn).

Pages bake the build day's readings; `useLiveRashifal` recalculates in the browser when the visitor's IST date is past the baked period. A daily rebuild (planned with the Supabase cron, Phase 3/4) keeps the HTML itself current for search engines. Siddhesh's manual overrides arrive with the dashboard (Phase 5).

## Birth places

`scripts/build-places.mjs` turns GeoNames dumps (CC BY 4.0, credited in the footer) into `public/data/places-v1.json`: every Indian place over 1,000 people, neighbouring-country towns over 15,000, world cities over 100,000 (≈ 13,400 places, ~157 KB compressed). Fields: name, Devanagari name (search alias), region, lat/lon (2 decimals), IANA zone. Downloaded on first focus of a place field; Indian places rank first. Manual latitude/longitude/time-zone entry is the fallback.

## Tool building blocks (`src/components/common/astro/`)

- `BirthFields` + `PlaceSearch` (ARIA combobox), `ToolFormCard`, `ToolActions` (PDF, share, change details), `use-birth-tool.ts` (one-person tools: form → engine → hash → scroll; opens shared links).
- Date and time use our own pickers (`components/common/form/DatePicker.tsx`, `TimePicker.tsx`, shared `use-popover.ts`), not the browser's: a calendar with month and year dropdowns (native selects, so phones show their wheel; years newest first, birth dates end this year), arrow-key navigation; time as hour, minute and an AM/PM switch that must be chosen on purpose, with "12 AM is midnight". Values stay `YYYY-MM-DD` / 24-hour `HH:MM`. Missing date or time shows an error under the field after a submit attempt. Results and PDFs show the time as "8:30 PM" (`formatClockTime`), so a wrong AM/PM is easy to spot. The Panchang uses the same `DatePicker`.
- `ToolCaution`: notice at the top of every Kundli, Milan and Manglik result (`ui.json` → `tools.caution`) — calculated by software, apps and traditions differ, confirm with an astrologer — with a link to the tool's consultation. The PDF footer (`tools.pdf.disclaimer`) says the same.
- `ManglikCard` adds a line when counting from the **Moon** would give the other answer (`tools.manglik.moonNote`), because many apps and quick matching reports count from the Moon sign; this is the usual reason another site's Manglik verdict differs from ours.
- Charts: `NorthIndianChart`, `SouthIndianChart` (`ChartView` adds the remembered style toggle), `RashiGlyph` (own SVG glyphs, not emoji).
- `kundli-view.ts`: Kundli → display text, shared by screen and PDF.
- PDF: `report/ReportPage.tsx` (`ReportSheet` off-screen, light-themed; `ReportPage` A4 frame) + `use-pdf-download.ts` → `src/lib/pdf/download-pdf.ts` (`html-to-image` + `jspdf`, both loaded on click). The browser draws each page, so Devanagari shapes correctly.
- **PDF rules:** report layouts use fixed columns, never screen breakpoints (a phone would otherwise reflow the A4 page); SVG shapes inside a report take explicit colours (`palette={reportPalette}`), because the renderer ignores CSS on shapes inside an `<svg>`; no `dark:` classes in anything a report renders.
- Rashifal UI: `rashifal/AreaMeters`, `LuckyChips`, `RashifalCard`, `use-live-rashifal.ts`.

## Adding a tool

Engine function + tests in `src/lib/astro/` → section (`docs/sections/SKILL.md`) with a `.lazy.tsx` wrapper → page config, route (`createSectionPage` with `toolJsonLd`), content in 3 languages, feature flag, navigation, sitemap entry (`src/config/pages/index.ts`) → `npm run check` → check the PDF in all three languages.
