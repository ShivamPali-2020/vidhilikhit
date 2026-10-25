---
name: vidhilikhit-section-milan-tool
description: The Kundli Milan tool — two birth forms, Ashtakoota guna score out of 36, koota table, Manglik for both, PDF.
---

# Kundli Milan tool (`milan-tool`)

Files: `src/components/section/milan-tool/` — `MilanToolSection.tsx` (server), `MilanTool.tsx` (client, via `.lazy.tsx`; includes its report), `ScoreRing.tsx`.

## Content

| Field | Type | Notes |
|---|---|---|
| `form` | `{ title, text?, submit, privacy }` | Form card holding both people |
| `resultsTitle` | string | "{boy} & {girl}" |
| `resultsTitleNoName` | string | When a name is missing |
| `cta` | `{ title, text, label, href }` | Links to Match Making |

## Behaviour

- Two fieldsets (`tools.form.boy` / `girl`); the hash uses prefixes `b` and `g`.
- Results: gold ring filling to the score, verdict, the eight kootas with each person's value and a bar, notes (Manglik balance, Nadi and Bhakoot exceptions), Manglik cards for both, booking card.
- The order matters: the first person is scored as the groom for Varna, Vashya and Gana (`ashtakoota(groom, bride)`).
