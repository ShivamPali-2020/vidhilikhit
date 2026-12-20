---
name: vidhilikhit-section-toolkit
description: The homepage free-tools bento grid ("Cosmic Toolkit") - tiles, drawings, tilt, feature gating.
---

# Free tools grid (`toolkit`)

Files: `src/components/section/toolkit/` - `Toolkit.tsx` (server), `ToolArt.tsx` (client line drawings that animate once), `TiltCard.tsx` (client mouse tilt).

## Content

| Field | Type | Notes |
|---|---|---|
| `eyebrow`, `title`, `subtitle` | string | Heading block |
| `badge` | string | Small label on every tile ("Free · PDF") |
| `tiles` | `{ tool, title, text, href }[]` (1–5) | `tool`: `kundli`, `kundliMatching`, `manglik`, `panchang`, `horoscope` |

## Behaviour

- Tiles whose feature is off are hidden; the section disappears if none are left.
- The first tile is the big one (2 wide, and 2 tall on large screens) with its drawing large. On the home page that is Kundli Milan (moved first in December 2026: matchmaking is what most visitors come for), then Kundli.
- Tilt follows the mouse only (no tilt on touch or with reduced motion); written as CSS variables so React doesn't re-render.
