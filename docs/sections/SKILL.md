---
name: vidhilikhit-sections
description: How to build, register and render a page section in Vidhilikhit (components/section/<name>, zod content schema, variants, registry, SectionRenderer, motion). Use when creating or changing any homepage or page section; indexes the per-section docs.
---

# Sections

A page is a list of sections (`src/config/pages/*.config.ts`). `SectionRenderer` looks each one up in the registry, validates its content, and renders it.

## Anatomy of a section

```
src/components/section/<name>/
  <Name>.tsx          component - receives SectionProps<Content>
  <name>.schema.ts    zod schema + inferred Content type + variants list
  index.ts            registry entry: { schema, variants, component }
```

Rules:
- **Pure**: no network fetching. Everything comes from `content` (validated), `variant`, `locale`, `id`. Sections that show a shared catalog (consultations, remedies, reviews) or generic labels may be `async` Server Components that call `getServices()` / `getDictionary(locale)` - static, build-time reads. This keeps the dashboard able to preview drafts with the same component.
- **No copy in code**: every visible string comes from `content` (or `ui.json` for generic labels).
- **Links** in content are language-free; render them with `ButtonLink` / `LocalizedLink` and pass `locale`.
- Server Component unless it needs interactivity or Framer Motion; split interactive parts into small `"use client"` children.
- **Heavy client parts load lazily.** The registry is imported by every page, so every client component it reaches ships on every page. A big interactive child (a tool, the Rashifal wheel) gets a `<Name>.lazy.tsx` wrapper - `dynamic(() => import("./<Name>").then((m) => m.<Name>))` in a `"use client"` file - and the section renders the wrapper. It is still in the HTML (server-rendered), but its code downloads only on pages that show it. `next/dynamic` in the registry itself does **not** split (Next's documented limitation for Server Components).
- Root element: `<section id={id}>` so `#id` links work.
- Tailwind classes only; theme tokens (`bg-surface`, `text-muted`, `text-accent-ink`…). See `docs/design-system/SKILL.md`.
- Above the fold: CSS entrance (`motion-safe:animate-rise`); the page's `<h1>` uses `motion-safe:animate-settle` (slide without fade, so it counts for LCP). Below the fold: `Reveal` / `StaggerGroup` from `components/common/motion`.
- Root element: `aria-labelledby` pointing at the heading id (`${id}-title`); headings via `SectionHeading` (eyebrow + `<h2>` + subtitle).

## Add a section

1. `src/components/section/<name>/<name>.schema.ts`:
   ```ts
   export const fooSchema = z.object({ title: z.string().min(1), cta: ctaSchema });
   export type FooContent = z.infer<typeof fooSchema>;
   export const fooVariants = ["default"] as const;
   ```
2. `<Name>.tsx`: `export function Foo({ id, content, variant, locale }: SectionProps<FooContent>)`.
3. `index.ts`: `export const fooSection: SectionDefinition<FooContent> = { schema, variants, component }`. Add `top: true` only for a section made to open a page under the fixed header (it leaves the header's room itself: `hero`, `page-hero`, `account`). When a page starts with any other section (its opening one hidden in the dashboard), `createSectionPage` adds the header's room before it.
4. `src/types/section.ts`: add `foo: FooContent` to `SectionContentMap` (and re-export the type).
5. `src/components/section/registry.ts`: add `foo: fooSection`, and `src/components/section/schemas.ts`: add `foo: fooSchema` (TypeScript errors until you do; `registry.test.ts` checks they match). The dashboard's page editor builds the section's form from the schema: strings become text fields (long ones and keys like `subtitle`, `text`, `answer` get several lines; `href` a link field; `z.iso.date()` a date), booleans switches, lists of strings and of objects editable lists; enums, literals and keys like `src`, `icon`, `tool` are codes and aren't shown. Name new keys so they read well, or add a friendly name in `dashboard.json` → `pages.fields`.
6. Add `{ id, type: "foo", enabled: true }` to the page config and its content to all three language files.
7. Write `docs/sections/<name>/SKILL.md` (purpose, content fields, variants) and list it below.
8. `npm run check`.

## Pages

Pages are built by `createSectionPage({ page, path, config, jsonLd? })` (`src/components/common/page/create-section-page.tsx`): metadata, breadcrumbs (visible + JSON-LD, injected into the first `page-hero`) and `SectionRenderer`, with the section order and visibility published from the dashboard (`layout:<page>`, `src/lib/content/page-layout.ts`) and the page's words with its published changes (`getPageContent`). A route file is three lines (see `src/app/[lang]/about/page.tsx`). Consultation pages and the 48 Rashifal pages use their own routes (`docs/sections/service-detail/SKILL.md`, `docs/sections/rashifal-detail/SKILL.md`).

## Sections

| Section | Doc | Used on |
|---|---|---|
| `hero` | `docs/sections/hero/SKILL.md` | Home |
| `page-hero` | `docs/sections/page-hero/SKILL.md` | Every inner page |
| `consultations` | `docs/sections/consultations/SKILL.md` | Home, Consultations |
| `meet-siddhesh` | `docs/sections/meet-siddhesh/SKILL.md` | Home, About |
| `journey` | `docs/sections/journey/SKILL.md` | Home, Consultations, consultation pages |
| `reviews` | `docs/sections/reviews/SKILL.md` | Home, About, Reviews |
| `review-form` | `docs/sections/review-form/SKILL.md` | Share your experience (`/review/`) |
| `remedies` | `docs/sections/remedies/SKILL.md` | Home, Remedies |
| `faq` | `docs/sections/faq/SKILL.md` | Most pages |
| `final-cta` | `docs/sections/final-cta/SKILL.md` | Most pages |
| `contact` | `docs/sections/contact/SKILL.md` | Contact |
| `legal` | `docs/sections/legal/SKILL.md` | Policies |
| `sky-today` | `docs/sections/sky-today/SKILL.md` | Home |
| `toolkit` | `docs/sections/toolkit/SKILL.md` | Home |
| `account` | `docs/sections/account/SKILL.md` | Account (`/account/`) |
| `rashifal-wheel` | `docs/sections/rashifal-wheel/SKILL.md` | Home |
| `kundli-tool` | `docs/sections/kundli-tool/SKILL.md` | Free Kundli |
| `milan-tool` | `docs/sections/milan-tool/SKILL.md` | Kundli Milan |
| `manglik-tool` | `docs/sections/manglik-tool/SKILL.md` | Manglik check |
| `panchang-tool` | `docs/sections/panchang-tool/SKILL.md` | Panchang |
| `rashifal-hub` | `docs/sections/rashifal-hub/SKILL.md` | Rashifal hub |
| *(page part)* service detail | `docs/sections/service-detail/SKILL.md` | `/services/<slug>/` |
| *(page part)* booking | `docs/sections/booking/SKILL.md` | `/book/<slug>/`, `/book/status/` |
| *(page part)* Rashifal reading | `docs/sections/rashifal-detail/SKILL.md` | `/horoscope/<period>/<rashi>/` |
| *(page part)* Rashifal of the year | `docs/sections/rashifal-detail/SKILL.md` → The year page | `/horoscope/<year>/<rashi>/` |

The tools share building blocks in `src/components/common/astro/` (birth form, place search, charts, PDF report frame, actions); see `docs/astro-engine/SKILL.md` → "Tool building blocks".
