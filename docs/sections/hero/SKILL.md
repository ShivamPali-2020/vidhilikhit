---
name: vidhilikhit-section-hero
description: The hero section of the Vidhilikhit homepage - its content fields, variants, animation approach and the Quick Kundli card.
---

# Hero section

Files: `src/components/section/hero/` (`Hero.tsx`, `HeroApp.tsx`, `hero.schema.ts`, `index.ts`).

## Content (`hero.schema.ts`)

| Field | Type | Notes |
|---|---|---|
| `eyebrow` | string, optional | Brand pill above the title, with the logo mandala ("Vidhilikhit by Nakshatra Astrology" - also gives search engines the brand name as visible text) |
| `greeting` | string, optional | Replaces the pill's text for a signed-in visitor once the page loads ("Namaste, {name}. Welcome back"; `HeroGreeting`, from `useMe`). The page's HTML always has the eyebrow. |
| `title` | string | The `<h1>` - one per page |
| `titleHighlight` | string, optional | Words of `title` drawn in `accent-ink` with a gold brush stroke that draws itself; must be part of `title` (validated) |
| `subtitle` | string | One or two sentences |
| `primaryCta` | `{ label, href }` | Main button (arrow icon) |
| `secondaryCta` | `{ label, href }`, optional | Outline button (sparkle icon) |
| `stats` | `{ value, label }[]` (max 4) | Trust figures in a tiled row ("10+" / "Years of practice"). Real facts only - never invented numbers |
| `rashis` | `{ title, hint, more }`, optional | **Phones only** (hidden from `md`): "Today's Rashifal · Tap your rashi" and the twelve rashis as a sideways row of chips right under the buttons (`HeroRashis.tsx`), each opening `/horoscope/today/<rashi>/`, the last (`more`) the Rashifal page. Added 2026-12 because phone visitors couldn't find Rashifal from the home page; shown while feature `horoscope` is on. The text column has `min-w-0` so the row scrolls instead of widening the hero |
| `quickKundli` | `{ title, text?, submit, note, badges? }`, optional | The Quick Kundli card; shown only while feature `kundli` is on. `badges` (max 2): short facts floating at the card's corners from `sm` |
| `app` | `{ title, text, textComputer? }`, optional | The "Get the app" strip under the stats (`HeroApp.tsx`): app icon, this line and the `InstallApp` button with its steps sheet (words from `ui.json` → `app`). In the page's HTML, so nothing moves on load; hidden in the installed app by CSS (`[@media(display-mode:standalone)]:hidden`), once the visitor installs, when the app is on the device already, and wherever the browser can't install (docs/app/SKILL.md has the full list). `text` on phones and tablets, `textComputer` with a mouse or trackpad (CSS) |

Variants: `default`.

## Behaviour

- Server Component (async only to load form labels when the card is shown).
- Two columns from `lg` (text left, card right); on phones the card follows the stats. The card (`QuickKundliCard.tsx`, loaded through `QuickKundliCard.lazy.tsx`) sits in a thin gold-to-indigo gradient frame and asks for date (Day · Month · Year dropdowns), time (Hour · Minute · AM/PM, starting at 12:00 PM) and place, then opens `/kundli/#…` with the details in the URL hash; the Kundli tool reads the hash and shows the result straight away. The card remembers the details on this device, shared with the Kundli and Manglik forms (`use-saved-drafts.ts`), with "Welcome back" / "Clear details" (`SavedDetailsBar`); `savedLabels` come from `ui.json` → `tools.saved`.
- Entrance is CSS (`motion-safe:animate-rise` with staggered delays; the `<h1>` uses `animate-settle`, a slide without fade, so it counts for LCP). Reduced-motion visitors see it still.
- Background: dawn glow, two slow aurora clouds (indigo and gold), `StarField`, a bottom fade - all in one clipped layer. The right column holds `ZodiacWheel` (`components/common/art/`): dial ticks, the twelve rashi glyphs on a turning ring, the nine grahas on their rings (`GrahaOrbits`) and the logo mandala, behind and around the card. Without the card, the wheel stands alone.
- The section clips only sideways (`overflow-x-clip`), so a dropdown or place list opened in the card can hang below the section.
- Graha colours come from `themeConfig.graha` (`bg-graha-surya` …).

Home content uses "Get your free Kundli" (`/kundli/`) as the secondary button.
