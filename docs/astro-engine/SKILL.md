---
name: vidhilikhit-astro-engine
description: Planned in-house Vedic astrology engine for Vidhilikhit (kundli, kundli milan, manglik, panchang, rashifal) built on astronomy-engine — conventions and accuracy rules. Use before writing any astrology calculation.
---

# Astro engine — planned (Phase 2)

Not built yet. Design: docs/PLAN.md §7.

- Location: `src/lib/astro/` — pure TypeScript, runs in the browser, no network calls.
- Positions: `astronomy-engine` (MIT, ±1 arcminute). Sidereal via Lahiri ayanamsa; whole-sign houses; Rahu/Ketu node type configurable.
- Tools: Janam Kundli (planets, lagna, rashi, nakshatra + pada, D9, Vimshottari dasha, North/South charts), Kundli Milan (Ashtakoota /36 + Manglik), Panchang, Rashifal generator (today/tomorrow/weekly/monthly).
- Not Swiss Ephemeris (AGPL licence), not paid APIs.
- Accuracy: a Vitest suite of ~50 reference charts checked against established Vedic software must pass before launch; show a note when the Moon is near a nakshatra boundary.
- Birth places: bundled GeoNames city list (CC BY 4.0 — credit in footer) with IANA time zones.

Fill this skill in when Phase 2 starts.
