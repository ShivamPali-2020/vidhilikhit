---
name: vidhilikhit-sections
description: How to build, register and render a page section in Vidhilikhit (components/section/<name>, zod content schema, variants, registry, SectionRenderer, motion). Use when creating or changing any homepage or page section; indexes the per-section docs.
---

# Sections

A page is a list of sections (`src/config/pages/*.config.ts`). `SectionRenderer` looks each one up in the registry, validates its content, and renders it.

## Anatomy of a section

```
src/components/section/<name>/
  <Name>.tsx          component — receives SectionProps<Content>
  <name>.schema.ts    zod schema + inferred Content type + variants list
  index.ts            registry entry: { schema, variants, component }
```

Rules:
- **Pure**: no network fetching. Everything comes from `content` (validated), `variant`, `locale`, `id`. Sections that show a shared catalog (consultations, remedies, reviews) or generic labels may be `async` Server Components that call `getServices()` / `getDictionary(locale)` — static, build-time reads. This keeps the dashboard able to preview drafts with the same component.
- **No copy in code**: every visible string comes from `content` (or `ui.json` for generic labels).
- **Links** in content are language-free; render them with `ButtonLink` / `LocalizedLink` and pass `locale`.
- Server Component unless it needs interactivity or Framer Motion; split interactive parts into small `"use client"` children.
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
3. `index.ts`: `export const fooSection: SectionDefinition<FooContent> = { schema, variants, component }`.
4. `src/types/section.ts`: add `foo: FooContent` to `SectionContentMap` (and re-export the type).
5. `src/components/section/registry.ts`: add `foo: fooSection` (TypeScript errors until you do).
6. Add `{ id, type: "foo", enabled: true }` to the page config and its content to all three language files.
7. Write `docs/sections/<name>/SKILL.md` (purpose, content fields, variants) and list it below.
8. `npm run check`.

## Pages

Pages are built by `createSectionPage({ page, path, config, jsonLd? })` (`src/components/common/page/create-section-page.tsx`): metadata, breadcrumbs (visible + JSON-LD, injected into the first `page-hero`) and `SectionRenderer`. A route file is three lines (see `src/app/[lang]/about/page.tsx`). Consultation pages use their own route (`docs/sections/service-detail/SKILL.md`).

## Sections

| Section | Doc | Used on |
|---|---|---|
| `hero` | `docs/sections/hero/SKILL.md` | Home |
| `page-hero` | `docs/sections/page-hero/SKILL.md` | Every inner page |
| `consultations` | `docs/sections/consultations/SKILL.md` | Home, Consultations |
| `meet-siddhesh` | `docs/sections/meet-siddhesh/SKILL.md` | Home, About |
| `journey` | `docs/sections/journey/SKILL.md` | Home, Consultations, consultation pages |
| `reviews` | `docs/sections/reviews/SKILL.md` | Home, About, Reviews |
| `remedies` | `docs/sections/remedies/SKILL.md` | Home, Remedies |
| `faq` | `docs/sections/faq/SKILL.md` | Most pages |
| `final-cta` | `docs/sections/final-cta/SKILL.md` | Most pages |
| `contact` | `docs/sections/contact/SKILL.md` | Contact |
| `legal` | `docs/sections/legal/SKILL.md` | Policies |
| *(page part)* service detail | `docs/sections/service-detail/SKILL.md` | `/services/<slug>/` |

Planned for Phase 2 with the astrology engine (docs/PLAN.md §6): `sky-today`, `toolkit` (free-tools bento), `rashifal-wheel`, and the hero's Quick Kundli card.
