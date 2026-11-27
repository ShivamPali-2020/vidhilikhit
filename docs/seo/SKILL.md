---
name: vidhilikhit-seo
description: SEO and AI-agent readiness for Vidhilikhit - page metadata, canonical and hreflang, robots and sitemap, preview noindex, structured data (JSON-LD) and llms.txt plans. Use when adding pages or changing metadata.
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
- **Old Wix URLs**: `public/_redirects` sends every known old address (consultations, readings, testimonials, policies, shop, members) to its new page with a 301.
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

## Planned

- **`/llms.txt` + `/llms-full.txt`** (Phase 6): generated from config - services, prices, booking steps, policies.
- Per-page share images (Phase 6), if useful.
- Daily rebuild (00:05 IST, Supabase cron → Cloudflare deploy hook, Phase 3/4) so the Rashifal and Panchang HTML stay current for search engines; until then visitors still see today's readings (recalculated in the browser).
- At launch: turn off Cloudflare's default AI-crawler block; set `NEXT_PUBLIC_SITE_ENV=production`.

## Rules

- One `<h1>` per page; headings in order.
- Real facts only in titles/descriptions (no invented numbers).
- Every new page: `generateMetadata` → `buildPageMetadata`, and an entry in `sitemap.ts`.
