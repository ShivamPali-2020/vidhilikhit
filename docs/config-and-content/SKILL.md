---
name: vidhilikhit-config-and-content
description: How Vidhilikhit's config-driven setup works - src/config files, feature flags, navigation, page section lists, and the per-language content JSON files with their validation. Use when changing text, adding a page, turning on a feature, or editing navigation.
---

# Config and content

Everything a non-developer might want to change lives in data, not in components.

## Config files (`src/config/`)

| File | Controls |
|---|---|
| `site.config.ts` | Brand name, practice ("Nakshatra Astrology", also the firm's name), astrologer (`fullName` "Siddhesh Sharad Joshi"; years of practice), contact details, the phone field's countries (`phoneCountries`: where it starts, which come first), social links, the footer's "Made with love by" credit (`credit`: name and LinkedIn). `baseSiteConfig` is the seed; `siteConfig` has the contact details and social profiles published from the dashboard's Settings page laid over it (`src/lib/content/site-settings.ts`) |
| `i18n.config.ts` | Languages, default language, labels, `isLocale()` |
| `features.config.ts` | On/off switch per feature. Off → its links disappear everywhere. Siddhesh can also switch the free tools and marketing pages off in the dashboard (`HIDEABLE_FEATURES`; the published `pages` document, written to `src/generated/pages.json` before the build): `isFeatureOn()` is both, `isFeatureBuilt()` only this file (the dashboard lists every built page so it can be switched back on). `booking` (the booking pages) follows Settings → How clients book (the published `booking` document → `src/generated/booking.json`; docs/booking-payments/SKILL.md) |
| `navigation.config.ts` | Header links (`"tools"` marks where "Free tools ▾" sits), the free `tools` (desktop panel and the menu sheet's tiles), the sheet's "More" links, phones' tab bar (shown once 3+ items are live; "Menu" is added after them), header CTA, footer columns and trust badges (hrefs are language-free) |
| `services.config.ts` / `remedies.config.ts` | Consultation prices, lengths, life areas and what the booking form asks for (`asks`: birth / couple / property / question), the seed the dashboard's Consultations page edits; `serviceIcons`, `bookingAsks`; remedy → consultation links (see `docs/catalogs/SKILL.md`) |
| `booking.config.ts` | Booking rules: opening hours per weekday (IST), gap, start-time step, notice, days ahead (the starting values: the dashboard's Availability page replaces them once saved), hold, capture window, confirm deadline, refund policy numbers, and `availabilityChoices` (what the dashboard offers) (`docs/booking-payments/SKILL.md`). The backend reads it too |
| `astro.config.ts` | Astrology engine settings: node type, dasha year, Rashifal time zone, default place (Pusad) - see `docs/astro-engine/SKILL.md` |
| `horoscope.config.ts` | Rashi URL slugs, period order, lucky-colour swatches, graha colours and numbers |
| `theme.config.ts` | Colour tokens for light/dark (see `docs/design-system/SKILL.md`) |
| `env.ts` | Validated public settings from `NEXT_PUBLIC_*` env vars |
| `pages/<page>.config.ts` | A page's sections, in order: `{ id, type, variant, enabled }`. `pages/index.ts` lists every page path for the sitemap |

All config objects use `as const satisfies <Type>` so typos fail the type check. Types live in `src/types/config.ts`.

## Content files (`src/content/<lang>/`)

- `ui.json`: interface labels (nav, theme, footer, accessibility). English defines the shape; a test (`src/content/content.test.ts`) fails if Hindi or Marathi miss or add a key.
- `<page>.json`: `{ "meta": { title, fullTitle?, description, breadcrumb? }, "sections": { "<section id>": { …content } } }`. `fullTitle` replaces the whole browser/search title (no " · Vidhilikhit" suffix) - used by the home page to lead with the brand.
  - `meta.description` ≤ 200 characters; `meta.breadcrumb` is the short name in breadcrumbs (defaults to `title`).
  - Files: `home`, `services-page`, `service-page` (shared part of every consultation page; `meta.title` uses `{service}`, `meta.descriptionMore` `{duration}` is added after the consultation's summary in its description when it fits, docs/seo/SKILL.md → Descriptions), `book` (the booking and status pages; `meta.title` uses `{service}`, words in `sections.booking`, checked by `bookingSchema`), `about`, `remedies-page`, `reviews-page`, `contact`, `privacy`, `terms`, `refund`, `disclaimer`, `kundli`, `kundli-matching`, `manglik`, `panchang`, `horoscope`, `horoscope-rashi` (shared words of the 48 Rashifal pages; `{rashi}`, `{western}`), `horoscope-year` (the yearly Rashifal pages, `/horoscope/<year>/<rashi>/`; `{rashi}`, `{latin}`, `{western}`, `{year}`).
- `astro.json`: names of grahas, rashis, nakshatras, tithis, yogas, karanas, months, kootas, house themes… (`astroNamesSchema`).
- `rashifal.json`: the Rashifal text library (`rashifalTemplatesSchema`); keys must match across languages (tested). Edit passages freely; keep `{placeholders}`.
- `ui.json` → `tools` (form, results, PDF labels shared by the free tools) and `horoscope` (periods, areas, colours).
- Catalogs (`services.json`, `remedies.json`, `../reviews.json`): see `docs/catalogs/SKILL.md`.
- `src/content/dashboard.json`: the dashboard's words, English only (`docs/dashboard/SKILL.md`).
  - Each section's content is validated by that section's zod schema at build time - invalid content **fails the build**.

These JSON files are the seed. What Siddhesh publishes from the dashboard is stored as changes over them (the content store, `public.site_content`): before every build `scripts/content.mjs` fetches the published changes into `src/generated/`, and the loaders lay them over the files (`mergePatch`, `src/lib/content/patch.ts`). That covers consultations (`services`, `services:<lang>`), business details (`site`), which pages show (`pages`) and marketing pages' section order and visibility (`layout:<page>`, the page in hyphens: `layout:kundli-matching`). **Page words, the Rashifal sentences, `ui.json` and the booking and account words are edited in these files only** (since 2026-11-05 the dashboard doesn't edit words; `getPageContent` reads the file as it is). A change to a seed file still shows wherever the dashboard hasn't changed that field.

## Links in content

Write site links without a language: `"/kundli/"`. They become `/en/kundli/`, `/hi/kundli/`… when rendered (`LocalizedLink`, `localizedHref`). Anchors (`#contact`), `tel:`, `mailto:` and `https://` links are used as-is (validated by `hrefSchema` in `src/lib/content/schema-primitives.ts`).

## Common tasks

**Change a piece of text**: edit it in all three `src/content/<lang>/*.json` files. Run `npm test`.

**Turn on a feature** (once its page exists): set it to `true` in `features.config.ts`. Its header/tab-bar links appear automatically.

**A page switched off** (here or in the dashboard): its header, menu, tab bar and footer links, its Home tool card and its sitemap entry disappear; `createSectionPage` shows "not found" (the feature comes from the page's path, `featureOfPath()` in `src/lib/navigation.ts`); a `ButtonLink` to it isn't rendered, and a `LocalizedLink` to it keeps its words but stops being a link. A page with its own route checks `isFeatureOn()` itself (the Rashifal sign pages do).

**Add a nav link**: add `{ label, href, feature? }` to `navigation.config.ts`; add the label key to `nav` in all three `ui.json` files.

**Add a page**:
1. Add the page key to `PageKey` in `src/types/content.ts`.
2. Create `src/content/<lang>/<page>.json` (all three languages) and register the imports in `src/lib/content/get-page-content.ts`.
3. Create `src/config/pages/<page>.config.ts` with its sections (start with a `page-hero`).
4. Create `src/app/[lang]/<route>/page.tsx` with `createSectionPage({ page, path, config })` (copy `src/app/[lang]/about/page.tsx`).
5. Add the path to `sitePages` in `src/config/pages/index.ts` (sitemap), and the page/config pair to `src/content/content.test.ts`.
6. Link it from `navigation.config.ts` if it should appear in menus.
