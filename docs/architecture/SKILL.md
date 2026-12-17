---
name: vidhilikhit-architecture
description: Overall architecture of the Vidhilikhit site - folder layout, static-export rules, where code belongs, and how data flows between the website, the Hono backend and Supabase. Read before adding files, routes or dependencies.
---

# Architecture

Full plan: `docs/PLAN.md`. This page covers what exists and the rules to keep it that way.

## Shape of the system

```
Browser ──► Cloudflare (static files from `out/`; `/e` visit beacons → `src/worker/` → backend)
   │
   ├──► Supabase Edge Function `api` (Hono)  ── money, secrets, Google, email, cron
   └──► Supabase (Postgres + Auth + Storage) ── reads/writes the user owns, under RLS
```

- **Website**: Next.js 16 App Router, built with `output: "export"` into plain files. No server at request time.
- **Backend**: one Hono app in `supabase/functions/`, written to be portable to Node.js / Next.js (see `docs/backend/SKILL.md`).
- **Data**: Supabase. Content is read at build time: `scripts/content.mjs` fetches what's published from the dashboard (`published_content()`) into `src/generated/` before `next build` and `next dev`, and the loaders lay it over the repo's seed files. User data is read in the browser under row-level security.

## Folders

| Path | What goes there |
|---|---|
| `src/app/` | Routes only, kept thin. `[lang]/` = public pages (root layout per language). `dashboard/` = Siddhesh's dashboard (its own root layout, English, `docs/dashboard/SKILL.md`). `(language-redirect)/` = `/` → language. `global-not-found.tsx`, `robots.ts`, `sitemap.ts`. |
| `src/components/dashboard/` | The dashboard's shell, pages and pieces, and `dashboard.schema.ts` (its words in `src/content/dashboard.json`). |
| `src/components/common/` | Shared building blocks: `Button`, `Container`, `LocalizedLink`, `SectionHeading`, `Eyebrow`, `Breadcrumbs`, `JsonLd`, `ServiceIcon`, `WhatsAppButton`, `logo/`, `art/` (GrahaOrbits, RemedyArt, LotusConstellation), `layout/` (Header, ToolsMenu, MenuSheet, AccountButton, Footer, MobileTabBar), `motion/`, `providers/`, `page/` (`createSectionPage`), `form/` (field styles), `astro/` (birth form, place search, charts, PDF report, Rashifal widgets - `docs/astro-engine/SKILL.md`), `SectionRenderer`. |
| `src/components/section/<name>/` | One folder per page section: component, `*.schema.ts`, `index.ts` (registry entry). Registered in `section/registry.ts`. |
| `src/config/` | Config-driven behaviour: `site`, `i18n`, `features`, `navigation` (header, tools, menu sheet, tab bar, footer), `theme`, `env`, `services`, `booking` (hours, notice, holds, refunds), `remedies`, `astro`, `horoscope`, `pages/*.config.ts` (+ `pages/index.ts` for the sitemap). `services` and `booking` are also read by the backend, so they import types by relative path only. |
| `src/content/<lang>/` | Text per language: `ui.json` (labels), `<page>.json` (meta + section content), catalogs `services.json` / `remedies.json`, `astro.json` (astrology names), `rashifal.json` (Rashifal text library). `src/content/reviews.json` holds reviews in the clients' own words. |
| `src/lib/` | Logic without UI: `astro/` (the astrology engine + tests), `pdf/` (PDF download, report theme), `i18n/`, `content/`, `catalog/` (services, remedies, reviews), `seo/` (metadata, JSON-LD), `api/` (backend client), `supabase/` (browser client, loaded on first use), `account/` (sign-in, account data), `phone/` (country codes, checking and saving phone numbers), `booking-rules/` (open times, deadlines, refunds - shared with the backend, relative imports only), `payments/` (the payment window, per gateway: `checkout.ts` + `razorpay.ts`), `app/` (install prompt, service worker, notifications; docs/app/SKILL.md), `utils/`, `booking.ts` (WhatsApp/booking links), `format.ts` (₹, dates, times, templates), `fonts.ts`, `navigation.ts`. |
| `src/hooks/` | Reusable React hooks (`use-session` = sign-in state). |
| `src/types/` | Every shared TypeScript type, one file per domain, re-exported from `src/types/index.ts`. |
| `src/worker/` | The Cloudflare Worker in front of the site, run only for `/e` (the visit beacons: robots dropped, city added, forwarded to the backend without the IP). Tested with Vitest; keep it tiny and dependency-free. |
| `supabase/functions/` | The backend (`api/index.ts` entry + `_shared/` code). |
| `supabase/migrations/`, `supabase/tests/` | Database schema and its row-level security tests (PGlite, in `npm test`). See `docs/supabase/SKILL.md`. |
| `public/` | Static files copied as-is: `sw.js` (the app's service worker), `app/` (app icons), `brand/` (logo sprite), `images/` (pre-optimised photos), `og/` (share image), `data/places-v2.json` and `data/places-v2/` (birth places: the main list and India's village files, `scripts/build-places.mjs`), `_headers`, `_redirects` (old Wix URLs). |
| `scripts/` | `content.mjs` (fetches the published content before builds; npm runs it) and one-off scripts run by hand (`build-places.mjs`, `build-phone-countries.mjs`, `build-app-icons.mjs`, `vapid-keys.mjs`). |
| `src/generated/` | Git-ignored output of `scripts/content.mjs`: `published.json` (every published document; server code only, via `src/lib/content/published.ts`) and `site.json` (business details; `site.config.ts` imports it). Empty `{}` when building from the seed. |
| `docs/` | These skills + `PLAN.md`. |

## Static export rules (Next 16)

Not available with `output: "export"`: Server Actions, Proxy (`proxy.ts`), ISR, cookies, rewrites/redirects/headers in `next.config`, the default image optimizer, dynamic segments without `generateStaticParams`.

So:
- Server work → the backend (`supabase/functions`).
- Redirects → `src/config/redirects.txt`, served as Cloudflare's `/_redirects` by `src/app/%5Fredirects/route.ts` (which adds the retired Rashifal years; docs/seo/SKILL.md). Headers → `public/_headers`.
- Records with unknown IDs → query strings (`/account/bookings?id=…`), not `[id]` segments.
- Images → pre-optimised files, `images.unoptimized: true`.
- Metadata routes (`robots.ts`, `sitemap.ts`) need `export const dynamic = "force-static"`.

Read `node_modules/next/dist/docs/` before using any Next.js API - this version differs from older training data (see `AGENTS.md`).

## Rules

- Server Components by default; add `"use client"` only for state, effects, browser APIs or Framer Motion.
- Section components never fetch data; they get validated `content` props (so the dashboard can preview them).
- Heavy libraries load on demand with `import()`: the astrology engine when a tool calculates, `html-to-image` + `jspdf` when a PDF is downloaded, the place list when a place field is focused, the notes editor (Tiptap, dashboard only) when a note field shows, `qrcode-generator` (MIT, pinned, dashboard only) when a Marketing link's QR shows. Apache ECharts (Apache-2.0, `echarts`, dashboard only) when an Insights chart first shows (`loadECharts()` imports `insights/kit/echarts-setup.ts`, which registers only the chart types used and the SVG renderer). Big client sections load through `.lazy.tsx` wrappers (`docs/sections/SKILL.md`).
- No hard-coded copy in components: text comes from `src/content/<lang>/`.
- `npm run check` (lint with zero warnings + typecheck + tests) must pass before any commit.
- JSDoc on every exported function/component/type; inline comments only where the *why* isn't obvious.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Local dev server (http://localhost:3000/en/) |
| `npm run build` | Static build into `out/` |
| `npm run preview` | Build + serve `out/` exactly as Cloudflare would (http://localhost:8787) |
| `npm run check` | Lint + typecheck + tests |
| `npm run functions:serve` / `functions:deploy` | Run / deploy the backend |
