---
name: vidhilikhit-seo
description: SEO and AI-agent readiness for Vidhilikhit - page metadata, canonical and hreflang, robots and sitemap, preview noindex, structured data (JSON-LD), the daily rebuild and IndexNow, Rashifal titles and FAQs, and llms.txt. Use when adding pages or changing metadata.
---

# SEO and AI agents

## In place (Phase 0)

- **Pre-rendered HTML** for every page in all three languages - content is readable without JavaScript.
- **Metadata** (`src/lib/seo/metadata.ts`):
  - `buildSiteMetadata(locale, tagline)` in the language layout: `metadataBase`, title template `%s · Vidhilikhit`, robots, Open Graph site name/locale.
  - `buildPageMetadata(locale, path, meta)` in each page: title, description, canonical, `hreflang` for en/hi/mr + `x-default`, Open Graph URL.
  - Page `meta` comes from `src/content/<lang>/<page>.json` (description ≤ 200 chars).
- **Preview builds are hidden**: `NEXT_PUBLIC_SITE_ENV=preview` → `<meta name="robots" content="noindex, nofollow">` and `robots.txt` → `Disallow: /`. Production allows everything and points to the sitemap.
- **`sitemap.xml`** (`src/app/sitemap.ts`): every page × language with alternates. Add new paths to `PAGES`.
- **Icons**: `src/app/icon.svg`, `apple-icon.png`, `favicon.ico`.

## In place (Phase 1)

- **JSON-LD** (`src/lib/seo/json-ld.ts`, rendered by `<JsonLd>`; facts from config so they never drift):
  - Home: `ProfessionalService` (address, phone, email, ₹ price range, languages) + `WebSite`. Contact: `ProfessionalService`.
  - About: `Person` (Siddhesh). Consultation pages: `Service` + `Offer` (₹).
  - Every inner page: `BreadcrumbList` (from `createSectionPage`). FAQ sections: `FAQPage` from the same items shown.
- **Share image**: `public/og/vidhilikhit.jpg` (1200×630, from the logo) on every page via `buildSiteMetadata`/`buildPageMetadata`, plus `summary_large_image` for X.
- **Old Wix URLs**: `src/config/redirects.txt` (Cloudflare's `_redirects` format, served as `/_redirects` by `src/app/%5Fredirects/route.ts` with the retired Rashifal years added at the end) sends every known old address (consultations, readings, testimonials, policies, shop, members) to its new page with a 301.
- **Sitemap** is generated from `src/config/pages/index.ts` + every consultation (+ Rashifal pages from Phase 2), skipping features that are off.
- Lighthouse (mobile, production settings): SEO 100, accessibility 100, best practices 100 on all page types.

## In place (Phase 2)

- **Tool pages** (`/kundli/`, `/kundli-matching/`, `/manglik-dosha/`, `/panchang/`): `WebApplication` JSON-LD (`toolJsonLd`: free, `isAccessibleForFree`, provider = the business) + breadcrumbs + FAQ. The Panchang ships the build day's real panchang for Pusad in its HTML.
- **Rashifal**: hub `/horoscope/` and 48 pages per language (`/horoscope/<today|tomorrow|weekly|monthly>/<rashi>/`) with their own titles and descriptions, `BreadcrumbList`, and the build day's reading in the HTML. Rashi pages link to each other and to every period.
- **Sitemap**: 72 URLs per language (216 total), including the Rashifal pages.
- **Redirect**: `/weekly-horoscope` → `/en/horoscope/` (301).
- Lighthouse (mobile, production settings): SEO, accessibility and best practices 100 on home, tools, hub and a rashi page.

## Brand search (2026-10-25)

- Home page: `meta.fullTitle` ("Vidhilikhit by Nakshatra Astrology · Vedic Astrologer Siddhesh, Pusad"; Devanagari + Latin brand in hi/mr) replaces the "%s · Vidhilikhit" template, and the description starts with the brand. The hero's brand pill puts "Vidhilikhit by Nakshatra Astrology" in the visible text.
- `WebSite` and `ProfessionalService` JSON-LD carry `alternateName` from `siteConfig.alternateNames` (Vidhilikhit by Nakshatra Astrology, विधिलिखित, Vidhi Likhit, Nakshatra Astrology Pusad); `ProfessionalService` also carries `legalName` (`siteConfig.practice`), and the `Person` is `astrologer.fullName` ("Siddhesh Sharad Joshi") with `alternateName` "Siddhesh" - Google reads `WebSite` `name`/`alternateName` for the site name in results.
- `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` / `NEXT_PUBLIC_BING_SITE_VERIFICATION` (optional) output the Search Console / Bing Webmaster ownership meta tags.
- Why "Vidhilikhit" doesn't find the site today: vidhilikhit.in still serves the old Wix site, whose title is "Astrologer Near Me | Nakshatra Astrological Services" (no brand) and whose description points to vidhilikhit.com. The new site is on the workers.dev preview, which is `noindex` on purpose. Rankings move only after launch on the real domain (see the go-live checklist in `docs/deployment/SKILL.md`). Off-site: a Google Business Profile named "Vidhilikhit by Nakshatra Astrology" (Pusad) and social profiles linking to the site, then added to `siteConfig.social` (`sameAs`).

## Fresh every day (2026-12-17)

Search engines and AI assistants read the HTML, so the daily pages must be rebuilt each day (visitors' browsers recalculate the readings anyway).

- **Which pages:** `src/lib/seo/fresh-pages.ts` (imports nothing; the backend shares it): today's and tomorrow's Rashifal, the Rashifal hub and the Panchang every day; the weekly readings on Mondays; the monthly ones on the 1st.
- **Daily rebuild:** the 5-minute sweep (`supabase/functions/_shared/site-refresh.ts`) POSTs the website's deploy hook (`DEPLOY_HOOK_URL`, the one Publish uses) once per Indian day, from 00:05 IST (`dailyRebuildDue()`); its heartbeat is `job_heartbeats` → `daily-rebuild`. A refused hook is tried again next sweep; a sweep that missed midnight rebuilds later that day. Both environments rebuild (about 30 builds a month each, within Workers Builds' free minutes). Without `DEPLOY_HOOK_URL` nothing happens. `SweepResponse.siteRebuilt` says when it started.
- **Sitemap `lastmod`:** `freshLastModified()` dates those pages: the build day, the week's Monday (weekly) or the month's 1st (monthly). Other pages carry none.
- **IndexNow** (Bing, Yandex and others; ChatGPT search reads Bing's index): the same sweep reads the site's `/build-info.json`; for a **production** build (`siteEnv: "production"`) newer than the last one pinged (`job_heartbeats` → `indexnow`, holding that build's `builtAt`) it sends that day's fresh URLs, taken from the site's own `sitemap.xml`, to `api.indexnow.org` with the key in `src/config/seo.config.ts` (`indexNowKey`; `public/<key>.txt` proves the site is ours). So every build (daily, Publish, a release) is announced once; preview sites never are. A refusal is tried again next sweep. `SweepResponse.indexNow` = URLs sent.

## Rashifal pages (2026-12-17)

- **Titles match how people search** (Search Console, December 2026): the Latin-letter name, the language's own words and the date, e.g. mr "Tula Rashi Today in Marathi | आजचे तूळ राशी भविष्य, 17 डिसेंबर 2026", hi "Aaj Ka Tula Rashifal | आज का तुला राशिफल, 17 दिसंबर 2026 (Libra)", en "Tula Rashi Today: Libra Horoscope for 17 December 2026". Words: `horoscope-rashi.json` → `reading.metaTitles` / `metaDescriptions` with `{rashi}` (page language), `{latin}` (the English content's name), `{western}` and `{date}` (`formatPeriodTitle()`: "17 December 2026", "14–20 December 2026", "December 2026"; Western digits, Marathi's comma before the year dropped). The dates are the build day's, which the daily rebuild keeps right.
- **Heading:** the `<h1>` stays in the page's language; under it `reading.subtitle` ("Tula (Libra)" in hi/mr, "Libra" in English). The reading's date line follows (live).
- **Answer-first:** the reading's first line opens in bold with `reading.lead` ("Tula rashi today, 17 December 2026:"), so Google and AI assistants can quote one self-contained sentence.
- **Questions** (`reading.faq`, `rashifalFaq()` in `src/lib/astro/rashifal-faq.ts`): lucky colour and number, the four areas with their scores, how the reading is written, and whether it's personal, answered from the reading itself. The page shows them (live, inside `LiveReading`) and gives the build day's as `FAQPage`.
- **JSON-LD:** `BreadcrumbList`, `FAQPage` and `Article` (`rashifalArticleJsonLd`): headline, description, `about`, `inLanguage`, `datePublished` (the build day, the week's Monday or the month's 1st) and `dateModified` (the build). The author and publisher are the practice (`Organization`, the business's `@id`), not Siddhesh: the engine writes the readings.

## Descriptions (2026-12-18)

Bing Webmaster Tools flags descriptions that are too short; it asks for 150–160 characters (`DESCRIPTION_MAX` = 160 in `src/lib/seo/metadata.ts`).
- **Rashifal** (`horoscope-rashi.json` → `metaDescriptions`): 140–160 characters once the rashi, sign and date are filled in, for every rashi, period and language (tested; a week across two months or years may run to 175).
- **Consultation pages:** the card's `summary`, then `service-page.json` → `meta.descriptionMore` ("A {duration} online consultation.") when both fit in 160 (`extendDescription()`); otherwise the summary alone. Every consultation's is 120–160 in each language (tested). A summary under about 100 characters should be lengthened in `services.json`.
- Pages hidden from search (booking status, unsubscribe, plan payment, review form) don't count.

## Rashifal of the year (2026-12-17)

`/horoscope/<year>/<rashi>/` in en/hi/mr for **this year and the next** (72 pages), searched all year and most from October to January ("rashi bhavishya 2027" / "rashifal 2027").
- **Years move on by themselves** (the user's choice, 2026-12-18): `rashifalYears` in `src/lib/astro/rashifal-years.ts` is the year in India when the site is built, and the next (2026 + 2027 until 31 December 2026, then 2027 + 2028…). The daily rebuild at 00:05 IST switches them on 1 January; nothing to change by hand. The engine works for any year (tested 2026–2035).
- **A year that drops out** redirects (301) to the same rashi's page of the current year, in any language, with or without the last slash (`yearRedirects()`; never a chain). Years before `FIRST_RASHIFAL_YEAR` (2026) never had pages.
- **Route:** the rashi route's `[period]` segment also takes the year (`generateStaticParams` adds both years; `isRashifalYear()` sends them to `year-page.tsx` beside `page.tsx`, with the year). Words: `src/content/<lang>/horoscope-year.json` (page key `horoscopeYear`, schema `rashifal-year.schema.ts`; `{rashi}`, `{latin}`, `{western}`, `{year}`).
- **Titles:** en "Tula Rashi 2027: Libra Yearly Horoscope and Rashifal", hi "Tula Rashifal 2027 | तुला राशिफल 2027 - वार्षिक राशिफल (Libra)", mr "Tula Rashi Bhavishya 2027 in Marathi | तूळ राशी भविष्य 2027". The `<h1>` is in the page's language.
- **Answer-first:** the bold `lead` ("2027 मध्ये तूळ राशी:") and the year's overview. **Engine only** (the user's choice, 2026-12-18): nothing on these pages comes from the dashboard; don't add a note or editor for them unasked.
- **Questions** (`yearFaq()` in `src/lib/astro/rashifal-year-words.ts`): how the year is, Sade Sati / Dhaiya, the best and careful months, when Jupiter changes sign; answered from the reading and given as `FAQPage`. Also `BreadcrumbList` and `Article` (author the practice).
- **Links:** a chip per year in each sign page's period nav (`PeriodNav`), a card per year with the 12 rashis on the hub (`ui.json` → `horoscope.yearHub`), the other rashis' years on each page, the sitemap (no `lastmod`: they don't change during the year) and llms.txt (`llms.json` → `rashifal.year`, a line per year).

## AI search (2026-12-17)

- **`/llms.txt`** and **`/llms-full.txt`** (`src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`, force-static; built by `buildLlmsTxt()` in `src/lib/seo/llms.ts`): in English, from the same config and content as the pages: who Siddhesh is, every consultation with its price and length, how to book (online or WhatsApp, as the build books), the free tools, Rashifal and its URL pattern, About / Reviews / Remedies, the policies and contact (plus profiles once set). The full version adds each consultation's description, every page's questions (each once) and the policies in full. The framing words are in `src/content/llms.json` (English only).
- **robots.txt** names the AI crawlers as allowed (`seoConfig.aiCrawlers`: OpenAI, Perplexity, Anthropic, Google-Extended, Applebot-Extended, Bingbot). Cloudflare's "Block AI crawlers" must stay **off** for the domain.
- **Bing Webmaster Tools:** verify the site (`NEXT_PUBLIC_BING_SITE_VERIFICATION`) and submit the sitemap; IndexNow then shows under its IndexNow page.

## Titles of the tools and Home (2026-12-17)

hi/mr tool titles lead with the Latin words people type, then the Devanagari ("Kundli in Marathi | मोफत जन्मकुंडली - …", "Aaj Ka Panchang | आज का पंचांग - …"); the Rashifal hub's too ("Rashi Bhavishya in Marathi | राशीभविष्य - …"); Home's hi/mr `fullTitle` starts "Vidhilikhit (विधिलिखित) by Nakshatra Astrology". English titles were already in Latin letters.

## Planned

- Per-page share images, if useful.

## Rules

- One `<h1>` per page; headings in order.
- Real facts only in titles/descriptions (no invented numbers).
- Every new page: `generateMetadata` → `buildPageMetadata`, and an entry in `sitemap.ts`.
