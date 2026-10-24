---
name: vidhilikhit-seo
description: SEO and AI-agent readiness for Vidhilikhit — page metadata, canonical and hreflang, robots and sitemap, preview noindex, structured data (JSON-LD) and llms.txt plans. Use when adding pages or changing metadata.
---

# SEO and AI agents

## In place (Phase 0)

- **Pre-rendered HTML** for every page in all three languages — content is readable without JavaScript.
- **Metadata** (`src/lib/seo/metadata.ts`):
  - `buildSiteMetadata(locale, tagline)` in the language layout: `metadataBase`, title template `%s · Vidhilikhit`, robots, Open Graph site name/locale.
  - `buildPageMetadata(locale, path, meta)` in each page: title, description, canonical, `hreflang` for en/hi/mr + `x-default`, Open Graph URL.
  - Page `meta` comes from `src/content/<lang>/<page>.json` (description ≤ 200 chars).
- **Preview builds are hidden**: `NEXT_PUBLIC_SITE_ENV=preview` → `<meta name="robots" content="noindex, nofollow">` and `robots.txt` → `Disallow: /`. Production allows everything and points to the sitemap.
- **`sitemap.xml`** (`src/app/sitemap.ts`): every page × language with alternates. Add new paths to `PAGES`.
- **Icons**: `src/app/icon.svg`, `apple-icon.png`, `favicon.ico`.

## Planned

- **JSON-LD** (Phase 1/6): `ProfessionalService` (address Pusad, phone), `Person` (Siddhesh), `Service` + `Offer` (₹ prices), `FAQPage`, `BreadcrumbList`, `WebSite`. Read `node_modules/next/dist/docs/01-app/02-guides/json-ld.md` first.
- **`/llms.txt` + `/llms-full.txt`** (Phase 6): generated from config — services, prices, booking steps, policies.
- **Open Graph images** per page, generated at build.
- **301 redirects** for old Wix URLs in `public/_redirects`.
- At launch: turn off Cloudflare's default AI-crawler block.

## Rules

- One `<h1>` per page; headings in order.
- Real facts only in titles/descriptions (no invented numbers).
- Every new page: `generateMetadata` → `buildPageMetadata`, and an entry in `sitemap.ts`.
