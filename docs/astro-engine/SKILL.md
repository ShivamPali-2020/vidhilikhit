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
| `milan.ts` | `ashtakoota(groom, bride)` and the koota tables (onlinejyotish.com / common North Indian practice); Nadi and Bhakoot exceptions are reported, not added to the score. Verdict thresholds (18 / 25 / 32) are `astroConfig.milanVerdicts` |
| `panchang.ts` | `calculatePanchang(date, place)`: limbs from sunrise to next sunrise with end times, sunrise/sunset (upper limb + refraction), moonrise, Amanta + Purnimanta month, adhika, Shaka/Vikram, Rahu Kaal, Yamaganda, Gulika, Abhijit |
| `rashifal.ts`, `rashifal-periods.ts`, `rashifal-words.ts` | Generator (below) |
| `rashifal-build.ts` / `rashifal-live.ts` | Build-time readings (cached per period and language) / in-browser refresh |
| `rashi-finder.ts` | `findMoonRashi(date, time \| null, timeZone)`: the Moon sign (rashi) at birth; without a time, the whole day: one rashi, or both and the minute the Moon changed sign (bisection). "Find my rashi" on the Rashifal page |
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

Pages bake the build day's readings; `useLiveRashifal` recalculates in the browser when the visitor's IST date is past the baked period. A daily rebuild (planned with the Supabase cron, Phase 3/4) keeps the HTML itself current for search engines.

**Siddhesh's own readings** (`public.rashifal_overrides`, written on the dashboard's Rashifal page): for a rashi, language and period (`daily` for a day, so both the "today" and "tomorrow" tabs; `weekly` keyed by the Monday; `monthly` by "2026-11"), his text replaces the generated paragraphs (split on empty lines); the meters and lucky colour and number stay (`applyOverrides` in `src/lib/astro/rashifal-overrides.ts`, shared by the build, the browser and the dashboard). The build applies the ones it pulled (`published.rashifal_overrides`); `useLiveRashifal` also fetches the current period's from Supabase's REST API with the public key on every visit (`fetchOverrides`, no client library), so a saved reading shows at once without a rebuild. Anyone may read them; only admins write.

**Editing the sentences:** the dashboard saves changes to `rashifal.json` as `rashifal:<lang>` drafts; after Publish the build writes them to `src/generated/rashifal.json` and `loadRashifalTemplates` lays them over the seed (`loadSeedRashifalTemplates` is the seed alone, for the editor). Placeholders must stay as in the seed; the editor checks.

## Birth places

`scripts/build-places.mjs` turns GeoNames dumps (CC BY 4.0, credited in the footer) into `public/data/places-v1.json`: every Indian place over 1,000 people, neighbouring-country towns over 15,000, world cities over 100,000 (≈ 13,400 places, ~157 KB compressed). Fields: name, Devanagari name (search alias), region, lat/lon (2 decimals), IANA zone. Downloaded on first focus of a place field; Indian places rank first. Manual latitude/longitude/time-zone entry is the fallback.

## Tool building blocks (`src/components/common/astro/`)

- `BirthFields` + `PlaceSearch` (ARIA combobox), `ToolFormCard`, `ToolActions` (PDF, share, change details), `use-birth-tool.ts` (one-person tools: form → engine → hash → scroll; opens shared links).
- `saved-birth.ts`: reads and writes the saved forms in `localStorage`, checking every field when it is read back; an untouched 12:00 PM counts as empty.
- **Result headlines:** `NightBand.tsx` is the night-sky indigo panel every result starts with (stars, gold and rose glows; `entrance={false}` for one in the page's first HTML), plus `BirthChips` for the date, time and place. Milan (`MatchBand`), Kundli (`KundliBand`: ascendant, Moon sign, star, Sun sign and the running dasha), Manglik (`ManglikBand`: a Mars badge in the verdict's colour) and Panchang (`PanchangBand`: tithi, nakshatra, sunrise, sunset, Abhijit and Rahu Kaal) build on it.
- **Colours for grahas:** `graha-colours.ts` gives each graha a dot in its traditional colour (`theme.config.ts` → `graha`). The planet table and dasha list use them.
- `PlanetTable`: a card per graha on phones and a table from `md` up, so nothing scrolls sideways. In the PDF (`dense`) it is always the table.
- **Birth date and time** (`components/common/form/DateSelect.tsx`, `TimeSelect.tsx`, on `NativeSelect.tsx`) are dropdowns that stay on screen, with no pop-up: Day · Month · Year (years newest first, ending this year; the day follows the month, so 31 becomes 30 in June), and Hour · Minute · an AM/PM switch.
  - The time starts at **12:00 PM** (`DEFAULT_TIME` in `BirthFields`, the usual stand-in for an unknown time). The hint under it (`tools.form.timeHint`) says so, explains 12 AM and 12 PM, and asks for the exact time.
  - Every select uses **16px text**: iPhones zoom into, and jump the page to, any smaller field that gets focus. That was the "scrolling issue" with the old calendar picker.
  - Values stay `YYYY-MM-DD` / 24-hour `HH:MM`. A missing date shows an error under the field after a submit attempt. Results and PDFs show the time as "8:30 PM" (`formatClockTime`), so a wrong AM/PM is easy to spot.
- **Panchang day:** the Panchang keeps a calendar (`DatePicker.tsx` + `use-popover.ts`), because it picks a day near today. From `sm` up it floats under its field; on phones it is a bottom sheet over a dimmed page (`panelClass`, `sheetBackdropClass`), so it never opens off-screen.
- **Saved details:** forms remember what the visitor types on this device (`use-saved-drafts.ts` on `saved-birth.ts`). Kundli, Manglik and the home Quick Kundli card share one entry (`SAVED_KEYS.self`: your own details); Kundli Milan has its own. `SavedDetailsBar` shows "Welcome back" and "Clear details". A shared link is shown but never saved over the visitor's details. The privacy policy and each form's `privacy` line say this; keep them in step.
- `ToolCaution`: notice at the top of every Kundli, Milan and Manglik result (`ui.json` → `tools.caution`) — calculated by software, apps and traditions differ, confirm with an astrologer — with a link to the tool's consultation. The PDF footer (`tools.pdf.disclaimer`) says the same.
- `ManglikCard` adds a line when counting from the **Moon** would give the other answer (`tools.manglik.moonNote`), because many apps and quick matching reports count from the Moon sign; this is the usual reason another site's Manglik verdict differs from ours.
- Charts: `NorthIndianChart`, `SouthIndianChart` (`ChartView` adds the remembered style toggle), `RashiGlyph` (own SVG glyphs, not emoji).
- `kundli-view.ts`: Kundli → display text, shared by screen and PDF.
- PDF: `report/ReportPage.tsx` (`ReportSheet` off-screen, light-themed; `ReportPage` A4 frame) + `use-pdf-download.ts` → `src/lib/pdf/download-pdf.ts` (`html-to-image` + `jspdf`, both loaded on click). The browser draws each page, so Devanagari shapes correctly.
- **PDF rules:** report layouts use fixed columns, never screen breakpoints (a phone would otherwise reflow the A4 page); SVG shapes inside a report take explicit colours (`palette={reportPalette}`), because the renderer ignores CSS on shapes inside an `<svg>`; no `dark:` classes in anything a report renders; glows are gradients, not `blur` (Safari's renderer drops filters).
- **PDF look:** every page opens with a night-sky band like the results on screen (brand, title, `details` chips such as the formatted birth date, time and place from `birthSummary()`, the gold mandala) and closes with the disclaimer and page number. A page clips whatever runs past its foot, so check the longest language (Marathi) whenever a report grows. The Kundli is two pages, the others one.
- **PDF download:** files are named `vidhilikhit-<tool>-<name>.pdf` and carry a title and author. `downloadPdf` saves the file and returns it; `ToolActions` then says where it went ("PDF saved…", `tools.actions.pdfSaved`) and, where the phone can share files, offers **Send PDF** (`navigator.share` with the file: WhatsApp, Drive…).
- Rashifal UI: `rashifal/AreaMeters`, `LuckyChips`, `RashifalCard`, `FindRashi`, `use-live-rashifal.ts`. **Rashi means the Moon sign everywhere** (readings count houses from it; "Your rashi" comes from "Find my rashi" or the profile's birth details, `useMyRashi`); the Sun sign appears only as a Kundli fact.

## Adding a tool

Engine function + tests in `src/lib/astro/` → section (`docs/sections/SKILL.md`) with a `.lazy.tsx` wrapper → page config, route (`createSectionPage` with `toolJsonLd`), content in 3 languages, feature flag, navigation, sitemap entry (`src/config/pages/index.ts`) → `npm run check` → check the PDF in all three languages.
