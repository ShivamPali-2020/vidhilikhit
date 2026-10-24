---
name: vidhilikhit-config-and-content
description: How Vidhilikhit's config-driven setup works — src/config files, feature flags, navigation, page section lists, and the per-language content JSON files with their validation. Use when changing text, adding a page, turning on a feature, or editing navigation.
---

# Config and content

Everything a non-developer might want to change lives in data, not in components.

## Config files (`src/config/`)

| File | Controls |
|---|---|
| `site.config.ts` | Brand name, practice, astrologer (years of practice), contact details, social links |
| `i18n.config.ts` | Languages, default language, labels, `isLocale()` |
| `features.config.ts` | On/off switch per feature. Off → its links disappear everywhere |
| `navigation.config.ts` | Header links, mobile tab bar, header CTA (hrefs are language-free) |
| `theme.config.ts` | Colour tokens for light/dark (see `docs/design-system/SKILL.md`) |
| `env.ts` | Validated public settings from `NEXT_PUBLIC_*` env vars |
| `pages/<page>.config.ts` | A page's sections, in order: `{ id, type, variant, enabled }` |

All config objects use `as const satisfies <Type>` so typos fail the type check. Types live in `src/types/config.ts`.

## Content files (`src/content/<lang>/`)

- `ui.json`: interface labels (nav, theme, footer, accessibility). English defines the shape; a test (`src/content/content.test.ts`) fails if Hindi or Marathi miss or add a key.
- `<page>.json`: `{ "meta": { title, description }, "sections": { "<section id>": { …content } } }`.
  - `meta.description` ≤ 200 characters.
  - Each section's content is validated by that section's zod schema at build time — invalid content **fails the build**.

These JSON files are the seed. In Phase 5 the build reads published content from Supabase (edited in Siddhesh's dashboard) and these files become the initial import.

## Links in content

Write site links without a language: `"/kundli/"`. They become `/en/kundli/`, `/hi/kundli/`… when rendered (`LocalizedLink`, `localizedHref`). Anchors (`#contact`), `tel:`, `mailto:` and `https://` links are used as-is (validated by `hrefSchema` in `src/lib/content/schema-primitives.ts`).

## Common tasks

**Change a piece of text**: edit it in all three `src/content/<lang>/*.json` files. Run `npm test`.

**Turn on a feature** (once its page exists): set it to `true` in `features.config.ts`. Its header/tab-bar links appear automatically.

**Add a nav link**: add `{ label, href, feature? }` to `navigation.config.ts`; add the label key to `nav` in all three `ui.json` files.

**Add a page**:
1. Add the page key to `PageKey` in `src/types/content.ts`.
2. Create `src/content/<lang>/<page>.json` (all three languages) and register the imports in `src/lib/content/get-page-content.ts`.
3. Create `src/config/pages/<page>.config.ts` with its sections.
4. Create `src/app/[lang]/<route>/page.tsx` using `getPageContent`, `buildPageMetadata` and `SectionRenderer` (copy `src/app/[lang]/page.tsx`).
5. Add the path to `PAGES` in `src/app/sitemap.ts`.
