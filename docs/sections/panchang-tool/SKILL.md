---
name: vidhilikhit-section-panchang-tool
description: The Panchang tool - any date and place, five limbs, sun and moon times, Hindu calendar, day periods bar, PDF.
---

# Panchang tool (`panchang-tool`)

Files: `src/components/section/panchang-tool/` - `PanchangToolSection.tsx` (server: build day's panchang for Pusad), `PanchangTool.tsx` (client, via `.lazy.tsx`), `PanchangBand.tsx` (the day at a glance), `PanchangView.tsx` (shared by page and PDF), `panchang-view.ts` (text helpers).

## Content

| Field | Type | Notes |
|---|---|---|
| `title` | string | "Panchang for {date}, {place}" |
| `note` | string | How it's calculated (under the results) |
| `cta` | `{ title, text, label, href }` | Muhurta card (`ToolBookCard`, books the consultation `href` names) |

## Behaviour

- The date is our calendar `DatePicker` (a bottom sheet on phones).
- `PanchangBand` heads the results: a night-sky band with weekday, paksha and month; the tithi and nakshatra at sunrise with their end times; sunrise and sunset; Abhijit (green) and Rahu Kaal (rose). It is in the page's first HTML, so it doesn't fade in (`entrance={false}`). The full panchang follows.
- No submit button: changing the date or place recalculates. "Today" jumps to today at the chosen place. The hash (`d`, `p`, `la`, `lo`, `z`) makes it shareable.
- On open, a shared hash wins; otherwise, if the build day is not today, it recalculates for today.
- Limbs show every value between sunrise and the next sunrise with end times ("until 11:56 am · Purnima"); times after midnight include the date.
- The day bar marks Abhijit (green) and Rahu Kaal, Yamaganda, Gulika (red) between sunrise and sunset.
- `print` mode uses fixed columns, never screen breakpoints, so the PDF looks the same from a phone.
- Nudges (`docs/sections/kundli-tool/SKILL.md` → Nudges): "Ask Siddhesh for a muhurta" under the results (WhatsApp with the day and place), the booking card, the PDF's last-page QR and the corner card.
