---
name: vidhilikhit-section-kundli-tool
description: The free Janam Kundli tool - form, results (charts, planets, dasha, Manglik), share link and PDF.
---

# Kundli tool (`kundli-tool`)

Files: `src/components/section/kundli-tool/` - `KundliToolSection.tsx` (server: loads names and labels), `KundliTool.tsx` (client, via `.lazy.tsx`), `KundliBand.tsx` (headline), `KundliResults.tsx`, `KundliReport.tsx` (two A4 pages).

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
- The form remembers the visitor's details on this device (shared with Manglik and the Quick Kundli card), with "Welcome back" / "Clear details"; see `docs/astro-engine/SKILL.md`.
- Results, top to bottom:
  1. Title and actions.
  2. `KundliBand`, a night-sky band: birth chips; ascendant, Moon sign, birth star and Sun sign as glass cards with glyphs; the running mahadasha and antardasha with a bar showing how far through it the person is.
  3. Caution, then the near-boundary note.
  4. Charts (D1, Moon, D9) in North or South style (remembered).
  5. Planets: cards on phones, a table from `md`, each graha with its colour dot.
  6. Birth details and birth-star attributes.
  7. Vimshottari dasha accordion (running period open, colour dots).
  8. Manglik summary and the booking card.
- Download PDF renders `KundliReport` off screen and saves it; Share uses the share sheet or copies the link.
- **Keep your kundli** card (`common/astro/SaveKundliCard.tsx`, behind the `account` flag): an elevated, benefit-led card rendered right under the chart (not a toolbar button) to pull focus to saving - the account is just how the chart gets kept, so it sells the save, not the sign-up. A gentle shimmer on the CTA is dropped under `prefers-reduced-motion`.
  - signed in: saves the chart to `saved_kundlis`, then shows a "saved" state with a link to My kundlis and a soft nudge to book a reading (`content.cta`);
  - signed out: goes to `/account/?next=` this chart (Google or a one-time email code - this is also where the account is created) and comes back after sign-in, ready to tap again.
  - Copy lives in `ui.json` → `tools.save` (all three languages). supabase-js loads only on tap.
