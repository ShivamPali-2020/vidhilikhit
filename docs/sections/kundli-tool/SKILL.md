---
name: vidhilikhit-section-kundli-tool
description: The free Janam Kundli tool — form, results (charts, planets, dasha, Manglik), share link and PDF.
---

# Kundli tool (`kundli-tool`)

Files: `src/components/section/kundli-tool/` — `KundliToolSection.tsx` (server: loads names and labels), `KundliTool.tsx` (client, via `.lazy.tsx`), `KundliResults.tsx`, `KundliReport.tsx` (two A4 pages).

## Content

| Field | Type | Notes |
|---|---|---|
| `form` | `{ title, text?, submit, privacy }` | The form card (shared tool shape) |
| `resultsTitle` | string | "Kundli of {name}" |
| `resultsTitleNoName` | string | When no name is given |
| `manglikLink` | string | Link text to the Manglik page (same details) |
| `cta` | `{ title, text, label, href }` | Indigo card under the results |

All other labels: `ui.json` → `tools` (form, actions, kundli, manglik, pdf).

## Behaviour

- Uses `useBirthTool` (shared with Manglik): validates the form, loads the engine on first use, calculates, writes the details to the URL hash and scrolls to the results. A link with a valid hash (share, Quick Kundli) calculates on open.
- Results: ascendant, Moon sign, nakshatra and Sun sign cards; the near-boundary note; charts (D1, Moon, D9) in North or South style (remembered); planet table; birth details and birth-star attributes; Vimshottari dasha accordion (running period open); Manglik summary; booking card.
- Download PDF renders `KundliReport` off screen and saves it; Share uses the share sheet or copies the link.
