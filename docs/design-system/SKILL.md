---
name: vidhilikhit-design-system
description: Vidhilikhit design system — logo-derived colour tokens, light/dark themes (default follows the device), fonts for English/Hindi/Marathi, Tailwind usage rules, the Logo component, and Framer Motion conventions. Use for any styling, theming, animation or logo work.
---

# Design system

## Colours

Source of truth: `src/config/theme.config.ts`. `tailwind.config.ts` turns each token into a CSS variable (light on `:root`, dark on `.dark`) and a Tailwind colour with opacity support.

| Token | Use |
|---|---|
| `bg`, `surface`, `subtle` | Page, raised surfaces, alternate section bands |
| `fg`, `muted` | Main text, secondary text |
| `border` | Hairlines, inputs |
| `primary` / `on-primary` | Main CTA fill / its text (indigo in light, gold in dark) |
| `accent` / `on-accent` | Decorative fills and glows — **never small text** |
| `accent-ink` | Gold that's safe as text (AA contrast on `bg`/`subtle`) |
| `brand.indigo`, `brand.gold` | Fixed brand colours (logo, illustrations), same in both themes |
| `brand.ivory`, `brand.lavender` | Text on the fixed indigo band (final call to action) |
| `brand.whatsapp` | WhatsApp buttons (white icon passes 3:1) |
| `graha.*` | The nine grahas in the hero illustration (`bg-graha-surya` …) |

Every text pair has been checked to WCAG AA (≥ 4.5:1). Re-check if you change a value.

Use: `bg-surface`, `text-muted`, `border-border/60`, `text-accent-ink`, `bg-[radial-gradient(…rgb(var(--c-accent)/0.2)…)]`. Never hard-code hex values in components.

## Themes

`next-themes` (`components/common/providers/Providers.tsx`): default **system** (follows the device). `ThemeToggle` switches only between light and dark — there is no "device setting" option in the UI; once a visitor clicks, their choice is remembered. Applied before first paint; the toggle's icon uses `dark:` classes so it is right before React loads. Tailwind `dark:` variants work everywhere.

## Fonts (`src/lib/fonts.ts`)

| Tailwind | Fonts |
|---|---|
| `font-display` | Plus Jakarta Sans (Latin, variable) → Poppins for Devanagari letters |
| `font-sans` (default) | Poppins (Latin + Devanagari), weights 400/500/600 |

Headings use `font-semibold`/`font-bold` with `tracking-tight` on large sizes. Poppins has no 700, so `font-synthesis-weight: none` on `.font-display` keeps Devanagari headings at 600 instead of a fake bold. On Hindi/Marathi pages `tracking-tight` is reset to normal (base rule in `tailwind.config.ts`): negative tracking runs Devanagari words together. There is no italic face; quotes use `font-display font-medium`.

Sizes after the switch from Cormorant (2026-10-25): page `<h1>` `text-[2.125rem] sm:text-5xl md:text-[3.25rem]`, section `<h2>` (`SectionHeading`) `text-3xl md:text-[2.625rem]`, home hero `text-[2.6rem] sm:text-6xl lg:text-[4.1rem]`.

Performance: only Latin files are preloaded (Jakarta variable + Poppins 400/500/600 — 4 files). Poppins's Devanagari files are declared with `unicode-range` and load when Hindi/Marathi text (or ₹) appears. Add a weight only if the design really uses it.

Header: the desktop links show from `xl` (1280 px); below that the menu button and the "Book Now" button. Poppins is wider than the old Mukta, and seven links don't fit at `lg`. The logo is `h-7` under 360px wide, so the header fits the smallest phones (320px).

Form fields that get focus (inputs, selects) use 16px text on phones, because iPhones zoom into anything smaller and jump the page. Long unbreakable text (email addresses) gets `[overflow-wrap:anywhere]`, so nothing pushes the page wider than the screen.

## Logo (`components/common/logo/Logo.tsx`)

Traced once from the original 5000 px PNG into `public/brand/logo-sprite.svg` (symbols `#mark`, `#wordmark`). Never redraw or alter the shapes.

- `variant="lockup"` (header), `"full"` (footer, stacked like the original), `"mark"` (mandala alone).
- Colour via `currentColor`: mandala indigo in light, gold in dark by default; override with `markClassName`.
- Pass `title` for an accessible name; omit for decorative use.
- Static copies: `public/brand/logo-full.svg`, `logo-mark-gold.svg`; app icons in `src/app/` (`icon.svg`, `apple-icon.png`, `favicon.ico`).

## Styling rules

- Tailwind classes only. The only stylesheet is `src/app/globals.css` (the three `@tailwind` lines).
- Inline `style` only for computed values (e.g. star positions, chart coordinates).
- Merge classes with `cn()` (`src/lib/utils/cn.ts`; `tailwind-merge` v2 because the project is on Tailwind v3).
- Mobile first; 16px side gutter (`Container`). Test at 360px wide.
- Focus: `focus-visible:ring-2 focus-visible:ring-accent`.

## Motion

- Library: `motion` (Framer Motion) via `LazyMotion` + `domAnimation`, **strict** — use `m.div`, never `motion.div`.
- `MotionConfig reducedMotion="user"` respects the device setting; CSS animations use `motion-safe:`.
- Presets: `components/common/motion/presets.ts` (`EASE_OUT_SOFT`, `riseVariants`, `inViewOnce`).
- Components: `Reveal` (single block), `StaggerGroup` + `StaggerItem` (lists).
- Above the fold, use CSS (`motion-safe:animate-rise` + `[animation-delay:…]`) so content shows before JavaScript.
- Animate only `transform` and `opacity`.
- Tailwind keyframes: `rise`, `settle` (rise without fade — use for the page `<h1>`, the LCP element), `twinkle`, `orbit-slow(er)`, `orbit-inner/middle/outer` (graha rings), `float`, `shimmer`, `marquee` (Today in the Sky strip on phones), `scroll-cue`, `draw` (an SVG path with `pathLength={1}` and `strokeDasharray={1}` drawing itself — the hero's brush stroke), `nudge` (an arrow leaning on) and `halo` (a gold ring breathing out) — both on the journey cards.
- 3D flips (remedy cards) use arbitrary properties (`[transform-style:preserve-3d]`, `[backface-visibility:hidden]`) and `motion-reduce:transition-none`.
- Art lives in `components/common/art/` as SVG using `currentColor`, so it follows the theme. `ZodiacWheel` (hero): dial ticks, the twelve `RashiGlyph`s in a turning ring, `GrahaOrbits` inside and the logo mandala at the centre.
- Tool drawings: rashi glyphs are our own SVGs (`components/common/astro/RashiGlyph.tsx`, never Unicode zodiac symbols, which phones show as emoji); toolkit tiles draw themselves once (`ToolArt`, `pathLength`); the Rashifal wheel turns on a spring the short way round.
- Charts (`components/common/astro/charts/`) colour each part through `paint()`: theme classes + `currentColor` on screen, explicit light colours (`reportPalette`) in PDFs — the PDF renderer ignores CSS on shapes inside an `<svg>`. Anything a PDF report renders must use fixed columns (no `sm:`/`lg:`), and no `dark:` classes.
