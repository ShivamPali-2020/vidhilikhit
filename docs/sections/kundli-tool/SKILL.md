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
| `cta` | `{ title, text, label, href }` | The booking card under the results (`href` names its consultation, see Nudges) |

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
  8. Manglik summary and the booking card (`ToolBookCard`, see Nudges).
- Download PDF renders `KundliReport` off screen and saves it; Share uses the share sheet or copies the link.
- **Keep your kundli** card (`common/astro/SaveKundliCard.tsx`, behind the `account` flag): an elevated, benefit-led card rendered right under the chart (not a toolbar button) to pull focus to saving - the account is just how the chart gets kept, so it sells the save, not the sign-up. A gentle shimmer on the CTA is dropped under `prefers-reduced-motion`.
  - signed in: saves the chart to `saved_kundlis`, then shows a "saved" state with a link to My kundlis and a soft nudge to book a reading (`content.cta`);
  - signed out: goes to `/account/?next=` this chart (Google or a one-time email code - this is also where the account is created) and comes back after sign-in, ready to tap again.
  - Copy lives in `ui.json` → `tools.save` (all three languages). supabase-js loads only on tap.

## Nudges (all the free tools)

Many visitors use the free tools without booking, so each result carries nudges toward Siddhesh: a line of text beside the result it is about, the booking card, a line on the PDF, and one small corner card once they've read their result. Never a modal over the page, a countdown or "only 2 slots left". Words: `ui.json` → `tools.ask` and `tools.pdf` (`ask`, `askMessage`, `askRef`, `askTools`); helpers: `src/lib/nudges.ts` (pure, tested).

- **Ask link** (`common/astro/AskLink.tsx`): one text link with an arrow, gold on the night-sky bands and accent-coloured elsewhere. It opens WhatsApp with the visitor's result **and birth details** already written (`askMessage`: the question, then "Birth details: Asha, 15 August 1990, 10:00, Pune…" per person); they read it and send it themselves. Marked `BOOKING_CHAT`, so the message ends with their website code like a booking chat, and noted for Insights as `asked` with the tool (never what was written; docs/dashboard/insights-tracking.md).
  - Kundli: under the running dasha in `KundliBand` ("Ask Siddhesh what this period means for you"; `{maha}` until `{until}` from `activePeriod`).
  - Manglik: under the verdict in `ManglikBand`, only when Mars is in a Manglik house (a cancelled dosha asks what the cancellation means for marriage).
  - Milan: under the verdict in `MatchBand`, worded by the score (`milanAskLabel`: low → cancellations, average → "what {score} of 36 means", good → "read both full charts").
  - Panchang: under the results ("Ask Siddhesh for a muhurta"), with the day and place, no birth details.
  - Rashifal pages: one line under the reading (`RashifalDetail`): "This reading is for every {rashi}. For your own chart, ask Siddhesh".
- **Welcome back** (`SavedDetailsBar` → `ask`): a returning visitor whose details were restored sees a short ask link in the "Welcome back" bar (Kundli, Manglik; Milan when both people are restored).
- **Booking card** (`common/astro/ToolBookCard.tsx`): the indigo card under the results, now personal ("Asha, what does your Saturn Mahadasha hold?", "Asha & Ravi: 24 of 36 is only the start"; `ask.*.card` / `cardNoName`). Its button books the consultation `content.cta.href` names (`/services/<slug>/`), the way the site books today: `toolBooking()` (`src/lib/catalog/tool-booking.ts`, server) gives `serviceBookingHref` and the sale info for `SaleBookLink` (online `/book/<slug>/`, or WhatsApp with the consultation, its price and any sale). A link that names no consultation, or a hidden one, keeps a plain link. Kundli → Complete Birth Chart, Manglik → Love & Relationship, Milan → Match Making, Panchang → Prasna.
- **PDF** (`usePdfDownload(tool, labels.pdf)` → `ask`, `ReportSheet ask`): the last page swaps the header mandala for a QR (same 84 px, no logo, medium error correction, so it stays easy to scan) that opens WhatsApp with "Namaste! I have a question about my Kundli PDF." and the website code, and its foot adds "Questions? Scan the code above, or WhatsApp +91 …" between the date and the page number. Nothing else on the page moves. The QR's message is English in every language on purpose: Devanagari takes nine bytes a letter in a link and would make the printed code too dense. If the QR can't be drawn the PDF is made as before.
- **The corner card** (`common/astro/NudgeCard.tsx`; asked for on 2026-12-19): a small indigo card that slides up in the bottom corner (on phones above the tab bar and left of the WhatsApp button; from `md` beside it), never covering the page or taking focus. Heading: the tool's personal card title (Rashifal: "This was for every Tula"); one line (`ui.json` → `tools.ask.popup`); **Ask on WhatsApp** (the same message as the tool's ask link) and **Book a consultation** (`popup.book` on every page; it books what the booking card books: `toolBooking()`, else the page's link); ✕ and Escape close it.
  - **Motion** (asked for "very animated", 2026-12-19): it springs up with a little bounce and tilt (Framer Motion), its lines come in one after another, a gold and rose light runs round its border (a turning conic gradient), and behind the words stars twinkle, a gold glow drifts and a light sweeps across; the sparkle twinkles, the WhatsApp icon wiggles every few seconds, Book has a breathing gold ring (`animate-halo`), ✕ turns on hover and the card lifts. All of it stops for visitors who ask for reduced motion (`MotionConfig reducedMotion="user"`, `motion-safe:`); the card still appears, still.
  - **When:** the result has been on screen for 20 seconds (`NUDGE_DELAY_MS`) **and** the visitor has scrolled the result's band (`watch`) into the top 40% of the screen, or 1.5 s after a PDF is saved (`usePdfDownload().saved`). On a Rashifal page, daily or yearly (`RashifalNudge`), as soon as they've scrolled past the reading. Panchang counts from the page opening (there's always a day shown).
  - **How often** (`src/lib/nudges.ts`, tested; `localStorage` → `vl-nudge`, one entry per card): each card counts on its own, one per tool (`kundli`, `milan`, `manglik`, `panchang`) and on Rashifal one per rashi (`rashifal:tula`, daily and yearly pages share it; `nudgeKey`). Each shows at most once a day; ✕ keeps that card away for 3 days, Ask or Book for 30 (a later ✕ never shortens it). Other cards aren't affected. Once per page at most. (Until 2026-12-19: one card for everything, once a week, 30 days after ✕.)
  - **Insights** (`trackNudge`): `nudged` when it slides up, `nudge_ask` (plus `asked`) and `nudge_book` when tapped, each with the tool. The Free tools card shows a "Nudge card" line under each tool (saw it → asked, tapped Book, booked after), docs/dashboard/SKILL.md → Insights → Free tools.
