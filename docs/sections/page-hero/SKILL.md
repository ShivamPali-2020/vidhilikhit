---
name: vidhilikhit-section-page-hero
description: The inner-page hero section — breadcrumbs, eyebrow, h1, subtitle and optional button; variants mandala and plain.
---

# Page hero (`page-hero`)

Files: `src/components/section/page-hero/`. Opening section of the inner pages, except the consultations page (`/services/`), where the consultations open the page themselves (`pageTitle`; its breadcrumbs stay in the structured data).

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

**Short on phones** (below `sm`), so what the page is for starts on the first screen (a tool's form, the reviews, the ways to get in touch): no visible breadcrumbs (the tab bar shows the page; the breadcrumb structured data stays), a smaller title and subtitle, less space below, and the next section's top padding cut to `pt-8` (`max-sm:[&+section]:pt-8` on the hero, which beats that section's own padding). Tablets and computers are unchanged.
