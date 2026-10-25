---
name: vidhilikhit-section-page-hero
description: The inner-page hero section — breadcrumbs, eyebrow, h1, subtitle and optional button; variants mandala and plain.
---

# Page hero (`page-hero`)

Files: `src/components/section/page-hero/`. Opening section of every inner page.

## Content

| Field | Type | Notes |
|---|---|---|
| `eyebrow` | string, optional | Gold label above the title |
| `title` | string | The page's `<h1>` |
| `subtitle` | string, optional | |
| `cta` | `{ label, href }`, optional | |
| `breadcrumbs` | — | **Not written in content.** `createSectionPage` adds it from `dict.nav.home` + `meta.breadcrumb` (or `meta.title`) |

Variants: `mandala` (faint turning mandala + stars, most pages), `plain` (policies).

## Behaviour

Server Component, CSS entrance. The `<h1>` uses `animate-settle` (slide, no fade) so the browser counts it as painted at once (good LCP); the rest uses `animate-rise`.
