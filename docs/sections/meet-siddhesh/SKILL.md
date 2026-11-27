---
name: vidhilikhit-section-meet-siddhesh
description: The Meet Siddhesh section - circular portrait in a turning gold mandala, 10+ years badge, lineage timeline, specialities; default and story variants.
---

# Meet Siddhesh (`meet-siddhesh`)

Files: `src/components/section/meet-siddhesh/`.

## Content

| Field | Type | Notes |
|---|---|---|
| `eyebrow`, `title`, `intro` | string | On the home page `title` is his full name, "Siddhesh Sharad Joshi" ("सिद्धेश शरद जोशी" in hi/mr) |
| `story` | string[] | Extra paragraphs, shown only in the `story` variant |
| `quote` | string, optional | His own words as a pull quote |
| `image` | `{ src, alt }` | Pre-optimised WebP under `public/` (now `/images/siddhesh.webp`, 720×720, cropped from the old site's photo) |
| `badge` | `{ value, label }` | Real facts only ("10+" / "years of practice") |
| `timeline` | `{ title, text }[]` (2–5) | Lineage steps |
| `specialitiesLabel`, `specialities` | string, string[] | Chips |
| `languages` | string, optional | |
| `cta` | `{ label, href }`, optional | |

Variants: `default` (home), `story` (About page).

## Behaviour

Server Component; portrait column is sticky on desktop; mandala halo turns slowly (`animate-orbit-slow`); badge floats; timeline staggers in.
