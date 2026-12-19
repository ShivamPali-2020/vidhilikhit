---
name: vidhilikhit-section-manglik-tool
description: The Manglik (Mangal dosha) check tool - Mars's house from the lagna (rule in astro.config), cancellations, chart, PDF.
---

# Manglik tool (`manglik-tool`)

Files: `src/components/section/manglik-tool/` - `ManglikToolSection.tsx` (server), `ManglikTool.tsx` (client, via `.lazy.tsx`; includes its one-page report), `ManglikBand.tsx` (headline).

## Content

| Field | Type | Notes |
|---|---|---|
| `form` | `{ title, text?, submit, privacy }` | Form card |
| `resultsTitle`, `resultsTitleNoName` | string | "Manglik check for {name}" |
| `kundliLink` | string | Link to the full Kundli with the same details |
| `cta` | `{ title, text, label, href }` | Booking card (`href` names its consultation) |

## Behaviour

Same flow as the Kundli tool (`useBirthTool`), including the details remembered on this device. Results open with `ManglikBand`: a night-sky band with the birth chips, a Mars badge in the verdict's colour (green for no dosha or cancelled, gold for mild, rose for Manglik), the verdict, its explanation and the Moon note when it applies. Below it, `ManglikCard` in detailed mode with `hideVerdict` (Mars's house from each point the rule counts from - by default only the lagna - cancellation reasons, the "traditions differ" note) beside the birth chart. A cancelled dosha reads "Not Manglik (dosha cancelled)" in green. Rules: `src/lib/astro/manglik.ts` (`docs/astro-engine/SKILL.md`).

Nudges (`docs/sections/kundli-tool/SKILL.md` → Nudges): an ask link under the verdict when Mars is in a Manglik house, one in the Welcome back bar, the personal booking card (`ToolBookCard`, wide), the PDF's last-page QR and the corner card.
