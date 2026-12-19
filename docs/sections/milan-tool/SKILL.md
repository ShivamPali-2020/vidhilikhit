---
name: vidhilikhit-section-milan-tool
description: The Kundli Milan tool - two birth forms remembered on the device, a night-sky match band with the score, colour-coded koota cards, Manglik for both, PDF.
---

# Kundli Milan tool (`milan-tool`)

Files: `src/components/section/milan-tool/`
- `MilanToolSection.tsx` (server)
- `MilanTool.tsx` (client, via `.lazy.tsx`): form, saved details, results layout and the PDF report
- `MatchBand.tsx`: the headline band
- `KootaCards.tsx`: the eight kootas
- `ScoreRing.tsx`: the ring, with a `night` tone for the band
- `koota-values.ts`: what each koota compares, shared by the cards and the PDF table
- `people.ts`: the two people and their colours

## Content

| Field | Type | Notes |
|---|---|---|
| `form` | `{ title, text?, submit, privacy }` | Form card holding both people. `privacy` says details are saved only on this device |
| `resultsTitle` | string | "{boy} & {girl}" |
| `resultsTitleNoName` | string | When a name is missing |
| `cta` | `{ title, text, label, href }` | Books Match Making (`ToolBookCard`, see the Kundli tool → Nudges) |

Labels: `ui.json` → `tools.milan`, which includes `legend` (full / some / no points) and `scaleNote`. `tools.saved` holds the "welcome back" line and "Clear details".

## Behaviour

- Two fieldsets (`tools.form.boy` / `girl`); the hash uses prefixes `b` and `g`. The order matters: the first person is scored as the groom for Varna, Vashya and Gana (`ashtakoota(groom, bride)`).
- **Phones:** each person's fields sit under a divider line with their name (a full box from `sm`), so the date dropdowns have room.
- **Person colours** (`PERSON_COLOURS`): gold for the first person, rose for the second. A dot in each fieldset legend, the avatar in the band and the dots in every koota card use them, so it is clear whose value is whose.

### Saved details

What the visitor types is saved on every edit in `localStorage` (`SAVED_KEYS.milan`, through `common/astro/use-saved-drafts.ts`) and never sent anywhere. `SavedDetailsBar` shows the note and the button.
- **Coming back:** on a later visit the form is filled in, with a "Welcome back" line. "Clear details" empties the form and the result, and removes the saved entry and the hash.
- **Shared links:** a shared link opens its result but is not saved over the visitor's own details. Only their edits are saved.
- **Your own side:** with nothing saved for Milan yet, a signed-in visitor whose profile gives their gender finds their own details (this device's `SAVED_KEYS.self`) already filled in on that side: male → boy, female → girl. The bar says so (`tools.saved.ownSide`). It's remembered once they edit the form.
- **Safety:** every saved field is checked when it is read back (bad fields come back empty). Blocked storage just means nothing is remembered.
- **Privacy policy:** the "Cookies and local storage" section (`privacy.json`) mentions this. Keep it in step if more tools start remembering details.

### Results, top to bottom

1. Title, plus the actions: PDF, Share, Change details.
2. `MatchBand`, on the shared `NightBand`:
   - each partner's initial, name, Moon sign (glyph) and star, and birth date, time and place, either side of the gold score ring;
   - the verdict as a coloured pill (green excellent, gold good, amber acceptable, rose low) and its explanation;
   - a score scale: rose up to 18, amber to 25, gold to 32, green to 36, with a marker that slides to the score.

   The thresholds are `astroConfig.milanVerdicts`, which the engine uses too. On phones the two partners sit side by side above the ring.
3. `ToolCaution`.
4. `KootaCards`: one card per koota (1 column on phones, 2 from `sm`, 4 from `lg`). Each card has the name and meaning, the points badge, a bar and each partner's value. Green means full points, gold some, rose none. An icon repeats the colour, and a legend explains it. These cards replace the old table, so **nothing scrolls sideways on a phone**. Nadi and Bhakoot exception notes follow.
5. Manglik: heading, then the balance note (green when balanced, amber when not), then `ManglikCard` for both.
6. Booking card ("Asha & Ravi: 24 of 36 is only the start"). Nudges (`docs/sections/kundli-tool/SKILL.md` → Nudges): an ask link under the verdict in `MatchBand`, worded by the score; one in the Welcome back bar when both people are restored; the PDF's last-page QR; the corner card.

### Motion and PDF

- **Motion:** the band rises in, the ring fills, the scale marker slides, and the koota cards and bars come in one after another. All of it plays once when the result appears.
- **PDF:** the report keeps a fixed-width koota table (`reportTable`), following the PDF rules in `docs/astro-engine/SKILL.md`.
