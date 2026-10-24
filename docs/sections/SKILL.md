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
- **Pure**: no data fetching, no server-only APIs. Everything comes from `content` (validated), `variant`, `locale`, `id`. This lets the dashboard preview drafts with the same component.
- **No copy in code**: every visible string comes from `content` (or `ui.json` for generic labels).
- **Links** in content are language-free; render them with `ButtonLink` / `LocalizedLink` and pass `locale`.
- Server Component unless it needs interactivity or Framer Motion; split interactive parts into small `"use client"` children.
- Root element: `<section id={id}>` so `#id` links work.
- Tailwind classes only; theme tokens (`bg-surface`, `text-muted`, `text-accent-ink`…). See `docs/design-system/SKILL.md`.
- Above the fold: CSS entrance (`motion-safe:animate-rise`). Below the fold: `Reveal` / `StaggerGroup` from `components/common/motion`.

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

## Sections

| Section | Doc | Status |
|---|---|---|
| `hero` | `docs/sections/hero/SKILL.md` | Phase 0 version; full "Cosmic Lotus" in Phase 1 |

Planned for Phase 1 (docs/PLAN.md §6): sky-today, toolkit, consultations, rashifal-wheel, meet-siddhesh, journey, reviews, remedies, faq, final-cta.
