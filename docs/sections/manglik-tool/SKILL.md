---
name: vidhilikhit-section-manglik-tool
description: The Manglik (Mangal dosha) check tool — Mars's house from the lagna (rule in astro.config), cancellations, chart, PDF.
---

# Manglik tool (`manglik-tool`)

Files: `src/components/section/manglik-tool/` — `ManglikToolSection.tsx` (server), `ManglikTool.tsx` (client, via `.lazy.tsx`; includes its one-page report).

## Content

| Field | Type | Notes |
|---|---|---|
| `form` | `{ title, text?, submit, privacy }` | Form card |
| `resultsTitle`, `resultsTitleNoName` | string | "Manglik check for {name}" |
| `kundliLink` | string | Link to the full Kundli with the same details |
| `cta` | `{ title, text, label, href }` | Booking card |

## Behaviour

Same flow as the Kundli tool (`useBirthTool`). Shows `ManglikCard` in detailed mode (Mars's house from each point the rule counts from — by default only the lagna — cancellation reasons, the "traditions differ" note) beside the birth chart. A cancelled dosha reads "Not Manglik (dosha cancelled)" in green. Rules: `src/lib/astro/manglik.ts` (`docs/astro-engine/SKILL.md`).
