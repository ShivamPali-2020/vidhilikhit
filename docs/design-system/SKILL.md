---
name: vidhilikhit-design-system
description: Vidhilikhit design system - logo-derived colour tokens, light/dark themes (dark on laptops, light on phones by default), fonts for English/Hindi/Marathi, Tailwind usage rules, the Logo component, and Framer Motion conventions. Use for any styling, theming, animation or logo work.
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
| `accent` / `on-accent` | Decorative fills and glows - **never small text** |
| `accent-ink` | Gold that's safe as text (AA contrast on `bg`/`subtle`) |
| `brand.indigo`, `brand.gold` | Fixed brand colours (logo, illustrations), same in both themes |
| `brand.ivory`, `brand.lavender` | Text on the fixed indigo band (final call to action) |
| `brand.whatsapp` | WhatsApp buttons (white icon passes 3:1) |
| `brand.phonepe`, `brand.razorpay` | The gateway's mark in "Secure payments by …" (`GatewayMark`), on a white tile in both themes |
| `graha.*` | The nine grahas in the hero illustration (`bg-graha-surya` …) |

Every text pair has been checked to WCAG AA (≥ 4.5:1). Re-check if you change a value.

**Chart colours** (Insights; `themeConfig.chart`, light and dark): `chart-1`…`chart-8` are the series colours in a **fixed order**: violet, gold, magenta, green, blue, orange, aqua, red. Each is stepped for its theme's `surface`. Give series their slot by what they are, never by rank, and never cycle past eight (fold the rest into "Other"). `chart-phase-1`…`4` are the journey's phases (looking → booking → paying → paid), one hue from faint to strong (violet in light, gold in dark). `chart-heat` is the strong end of heat shading, which fades from `surface` (`heatColor()`). They're CSS variables (`--c-chart-1`) and Tailwind colours (`bg-chart-1`) for HTML legends. ECharts gets the same hexes from `chartTheme(mode)` (`src/lib/insights/chart-theme.ts`).

The order and the phases were checked with the data-viz palette validator (lightness band, chroma, colour-blind and normal-vision separation between neighbours, contrast) on 2026-12-16. In light, gold, magenta, orange and aqua sit under 3:1 on white, and in dark slots 7↔8 sit in the colour-blind floor band. So **every chart has a legend or direct labels and a "Show as table" view**. Text never takes a series colour. Labels inside a coloured block are white, near-black (`brand-indigo`) on gold. Re-run the validator if you change a value; `src/config/theme.config.test.ts` keeps the phases' order and contrast.

Use: `bg-surface`, `text-muted`, `border-border/60`, `text-accent-ink`, `bg-[radial-gradient(…rgb(var(--c-accent)/0.2)…)]`. Never hard-code hex values in components.

## Themes

`next-themes` (`components/common/providers/Providers.tsx`): each device starts **dark on laptops and desktops** and **light ("Dawn") on phones and tablets** (the user's choice, 2026-11-06), whatever the device's own light/dark setting (`enableSystem={false}`). `deviceThemeScript` (`src/lib/theme/device-theme.ts`, tested) runs in the `<head>` of the website, the dashboard and the 404 page before the first paint: with nothing saved yet, it saves the device's start (`LAPTOP_QUERY`: at least 1024 px wide with a mouse or trackpad), which `next-themes` then applies; light is the fallback when storage is blocked. `ThemeToggle` switches between light and dark; once a visitor clicks, their choice is remembered (`localStorage` → `theme`). Applied before first paint; the toggle's icon uses `dark:` classes so it is right before React loads. Tailwind `dark:` variants work everywhere.

## Fonts (`src/lib/fonts.ts`)

| Tailwind | Fonts |
|---|---|
| `font-display` | Plus Jakarta Sans (Latin, variable) → Poppins for Devanagari letters |
| `font-sans` (default) | Poppins (Latin + Devanagari), weights 400/500/600 |

Headings use `font-semibold`/`font-bold` with `tracking-tight` on large sizes. Poppins has no 700, so `font-synthesis-weight: none` on `.font-display` keeps Devanagari headings at 600 instead of a fake bold. On Hindi/Marathi pages `tracking-tight` is reset to normal (base rule in `tailwind.config.ts`): negative tracking runs Devanagari words together. There is no italic face; quotes use `font-display font-medium`.

Sizes after the switch from Cormorant (2026-10-25): page `<h1>` `text-[2.125rem] sm:text-5xl md:text-[3.25rem]`, section `<h2>` (`SectionHeading`) `text-3xl md:text-[2.625rem]`, home hero `text-[2.6rem] sm:text-6xl lg:text-[4.1rem]`.

Performance: only Latin files are preloaded (Jakarta variable + Poppins 400/500/600 - 4 files). Poppins's Devanagari files are declared with `unicode-range` and load when Hindi/Marathi text (or ₹) appears. Add a weight only if the design really uses it.

Header and menu (`components/common/layout/`):
- **Desktop (from `lg`):** five links - Consultations, Rashifal, Kundli Milan, **Free tools ▾**, About (Rashifal and Kundli Milan, the two most visited tools, also stay in Free tools; links `gap-3`, `gap-6` from `xl`, so the Marathi labels and Book Now fit at 1024 px) - then language, theme, the account button and "Book Now". "Free tools" opens `ToolsMenu`: a panel of tool tiles (indigo square with a gold icon, name, a one-line hint from `ui.json` → `menu.toolHints`) with "Book Now" as the last tile.
- **Below `lg`:** `MenuSheet`, a `<dialog>` that slides up from the bottom on phones (`animate-sheet-up`, grab handle, max 88dvh) and in from the right on tablets (`animate-sheet-left`). Top to bottom: the visitor (greeting, or "Sign in"), then "{rashi} today" once their rashi is known (found with Find my rashi, or from their profile; `useMyRashi`), the tools as a 3-column grid of tiles with booking last (gold), "More" links, WhatsApp and call, and a sticky bottom bar with language and a labelled Light/Dark segmented `ThemeToggle`. A tap on the dimmed page closes it.
- **Phones** open the sheet from the tab bar's last item, "Menu" (`openMenu()` in `menu-events.ts`); the top header shows the logo, language, the 1-tap `ThemeToggle` pill, and the account button. Tablets use the header's menu button.
- **Account button** (`AccountButton`): a person icon, or once signed in a gold circle with the person's initial (`useMe`).
- The logo is `h-7` under 360px wide, so the header fits the smallest phones (320px).

Phone numbers use `PhoneField` (`components/common/form/`): the flag and code in front, the phone's own country list laid invisibly over them (`siteConfig.phoneCountries.popular` first, then every country by name in the page's language), then the number. Typing or pasting "+44…" picks the country; a number of the wrong length gets "A mobile number in India has 10 digits" after leaving the field or on saving. Save `completePhone(value)` (`src/lib/phone/`): `"+919876543210"`, `""` when empty, `null` when it needs checking. Country codes and mobile lengths come from Google's libphonenumber data (`scripts/build-phone-countries.mjs`; the site doesn't load that library).

Form fields that get focus (inputs, selects) use 16px text on phones, because iPhones zoom into anything smaller and jump the page. Long unbreakable text (email addresses) gets `[overflow-wrap:anywhere]`, so nothing pushes the page wider than the screen.

## Logo (`components/common/logo/Logo.tsx`)

Traced once from the original 5000 px PNG into `public/brand/logo-sprite.svg` (symbols `#mark`, `#wordmark`). Never redraw or alter the shapes.

- `variant="lockup"` (header), `"full"` (footer, stacked like the original), `"mark"` (mandala alone).
- Colour via `currentColor`: mandala indigo in light, gold in dark by default; override with `markClassName`.
- Pass `title` for an accessible name; omit for decorative use.
- Static copies: `public/brand/logo-full.svg`, `logo-mark-gold.svg`; app icons in `src/app/` (`icon.svg`, `apple-icon.png`, `favicon.ico`).
- **Header logo** (`AnimatedLogo.tsx`, the lockup, `h-7` under 360px, `h-9`, `md:h-12`): when a page first opens, the mandala blooms open, "VIDHILIKHIT" rises into place from below its line and "by Nakshatra Astrology" slides in. Then a slanted band of gold light crosses the letters every 9 s, the mandala keeps turning (a full turn every 24 s, `logo-turn`, on phones and computers); no glow behind it. On hover (the link is a `group`) the mandala turns a third further and the light crosses at once. The name and tagline are the same wordmark shown twice, each clipped to its line (`NAME_BOTTOM`), so the shapes stay untouched. CSS only; still with reduced motion. The header stays mounted between pages, so the opening plays once per visit.

## Styling rules

- Tailwind classes only. The only stylesheet is `src/app/globals.css` (the three `@tailwind` lines).
- Inline `style` only for computed values (e.g. star positions, chart coordinates).
- Merge classes with `cn()` (`src/lib/utils/cn.ts`; `tailwind-merge` v2 because the project is on Tailwind v3).
- Mobile first; 16px side gutter (`Container`). Test at 360px wide.
- The page never scrolls sideways: `<html>` has `overflow-x-clip` (both root layouts), rows that swipe scroll inside themselves (`overflow-x-auto`), and anything visually hidden inside one (`sr-only` checkboxes) sits in a `relative` parent, or it escapes the row and widens the page. Grids that gain columns at a breakpoint start with `grid-cols-1`, so long content (a path, a row of chips) can't stretch the one column on phones.
- Focus: `focus-visible:ring-2 focus-visible:ring-accent`.

## Motion

- Library: `motion` (Framer Motion) via `LazyMotion` + `domAnimation`, **strict** - use `m.div`, never `motion.div`.
- `MotionConfig reducedMotion="user"` respects the device setting; CSS animations use `motion-safe:`.
- Presets: `components/common/motion/presets.ts` (`EASE_OUT_SOFT`, `riseVariants`, `inViewOnce`).
- Components: `Reveal` (single block), `StaggerGroup` + `StaggerItem` (lists).
- Above the fold, use CSS (`motion-safe:animate-rise` + `[animation-delay:…]`) so content shows before JavaScript.
- Animate only `transform` and `opacity`.
- Tailwind keyframes: `rise`, `settle` (rise without fade - use for the page `<h1>`, the LCP element), `twinkle`, `orbit-slow(er)`, `orbit-inner/middle/outer` (graha rings), `float`, `shimmer`, `scroll-cue`, `draw` (an SVG path with `pathLength={1}` and `strokeDasharray={1}` drawing itself - the hero's brush stroke), `nudge` (an arrow leaning on) and `halo` (a gold ring breathing out) - both on the journey cards - `sheet-up` / `sheet-left` (the menu sheet arriving), and the header logo's `bloom`, `logo-turn` (the mandala's full turn every 24 s, on every screen), `logo-name`, `logo-line`, `logo-sweep` and `logo-sweep-once` (`AnimatedLogo`).
- Art lives in `components/common/art/` as SVG using `currentColor`, so it follows the theme. `ZodiacWheel` (hero): dial ticks, the twelve `RashiGlyph`s in a turning ring, `GrahaOrbits` inside and the logo mandala at the centre.
- Tool drawings: rashi glyphs are our own SVGs (`components/common/astro/RashiGlyph.tsx`, never Unicode zodiac symbols, which phones show as emoji); toolkit tiles draw themselves once (`ToolArt`, `pathLength`); the Rashifal wheel turns on a spring the short way round.
- Charts (`components/common/astro/charts/`) colour each part through `paint()`: theme classes + `currentColor` on screen, explicit light colours (`reportPalette`) in PDFs - the PDF renderer ignores CSS on shapes inside an `<svg>`. Anything a PDF report renders must use fixed columns (no `sm:`/`lg:`), and no `dark:` classes.
