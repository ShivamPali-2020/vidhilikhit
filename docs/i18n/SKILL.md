---
name: vidhilikhit-i18n
description: Languages on the Vidhilikhit site (English, Hindi, Marathi) - URL structure, root redirect, language switcher, dictionaries, content parity test, Devanagari fonts, and how to add text or a language.
---

# Languages (i18n)

English (`en`), Hindi (`hi`), Marathi (`mr`). Config: `src/config/i18n.config.ts`; type `Locale` in `src/types/i18n.ts`.

## URLs

- Every page lives under a language: `/en/…`, `/hi/…`, `/mr/…` (`src/app/[lang]/`, `generateStaticParams`, `dynamicParams = false`).
- `/` (`src/app/(language-redirect)/`) redirects instantly: saved choice → browser language (hi/mr) → English (`languageRedirectScript()` in `src/lib/i18n/redirect-script.ts`, tested). The jump keeps everything after `?` and `#` (`/?utm_source=instagram` → `/en/?utm_source=instagram`) and keeps the referring site in `sessionStorage` for the next page, so Insights counts where the visitor came from (docs/dashboard/insights-tracking.md). A meta refresh to `/en/` covers no-JavaScript visitors and crawlers.
- Each language tree has its own root layout so `<html lang>` is correct; unknown URLs hit `src/app/global-not-found.tsx` (all three languages).

## Switching

`LanguageSwitcher` keeps the same page (`switchLocaleInPath`), saves the choice in `localStorage` (`vl-locale`), and does a full page load so fonts and `lang` apply cleanly.

## Text

- Interface labels: `src/content/<lang>/ui.json` via `getDictionary(locale)` (server-side; passed to client components as props).
- Page content: `src/content/<lang>/<page>.json` via `getPageContent(page, locale)`.
- Catalogs: `src/content/<lang>/services.json` and `remedies.json` (`docs/catalogs/SKILL.md`). Reviews stay in the language the client wrote them (`lang` field).
- WhatsApp messages (`ui.json` → `booking`) are written per language and avoid gendered verb forms where possible (e.g. "मुझे … बुक करना है").
- Prices use Western digits in every language (`formatInr`); dates and times are formatted with `Intl` in the page language (`formatDate`, `formatTime`, `formatPeriod`… in `src/lib/format.ts`).
- Astrology vocabulary (`astro.json`) and the Rashifal library (`rashifal.json`) exist per language. Marathi uses its own forms: पक्ष **शुद्ध / वद्य**, **तूळ**, **शततारका**, **राशीभविष्य** (as in the navigation), house ordinals in the oblique case ("पहिल्या स्थानात"); Hindi uses शुक्ल/कृष्ण and "पहले भाव में". Graha names are masculine in both, which the event templates rely on.
- Rashifal event dates show day and month only: a Hindi short weekday ("शनि") would read as Saturn.
- `npm test` fails if the three `ui.json` files don't have identical keys, if any page's section content is invalid in any language, if a consultation or remedy is missing in a language, if a policy has a different number of sections in one language, or if `astro.json` / `rashifal.json` are invalid or differ in keys.
- Hindi/Marathi seed text was drafted by the developer; Siddhesh reviews and edits it (dashboard, Phase 5).
- Use natural phrasing, not word-for-word translation. Brand name stays "Vidhilikhit" in Latin script in the logo.

## Fonts

Poppins covers Latin and Devanagari, so body text and Hindi/Marathi headings share one family; Latin headings use Plus Jakarta Sans. `tracking-tight` is reset on `hi`/`mr` pages. See `docs/design-system/SKILL.md`.

## SEO

Each page outputs `canonical` + `hreflang` links for all three languages and `x-default` (English) via `buildPageMetadata` (`src/lib/seo/metadata.ts`). `sitemap.xml` lists every page in every language with alternates.

## Add a language

1. Add the code to `Locale` (`src/types/i18n.ts`) and to `i18nConfig` (labels, `intl`, `ogLocale`).
2. Create `src/content/<code>/` with every file; register them in `src/lib/i18n/dictionary.ts` and `src/lib/content/get-page-content.ts`.
3. If it uses a new script, add fonts in `src/lib/fonts.ts` and the `html[lang]` rule in `tailwind.config.ts`.
4. `npm run check`.
