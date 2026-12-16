/**
 * Design tokens for the whole site.
 *
 * Colours come from the logo: deep indigo `#16003B` (wordmark) and saffron
 * gold `#F6AC0B` (mandala). `tailwind.config.ts` turns these into CSS
 * variables, so components only ever use Tailwind classes such as `bg-bg`,
 * `text-fg` or `text-accent-ink`, and both themes switch automatically.
 *
 * Keep this file free of `@/` imports: Tailwind loads it directly.
 * See `docs/design-system/SKILL.md`.
 */

/** Hex colour, e.g. `#16003B`. */
type Hex = `#${string}`;

/** Every semantic colour a component may use. Each theme must define all of them. */
export type ColorTokens = {
  /** Page background. */
  bg: Hex;
  /** Cards, menus and other raised surfaces. */
  surface: Hex;
  /** Alternate section background, for gentle banding between sections. */
  subtle: Hex;
  /** Main text. */
  fg: Hex;
  /** Secondary text (captions, hints). */
  muted: Hex;
  /** Hairlines and input borders. */
  border: Hex;
  /** Main call-to-action fill. */
  primary: Hex;
  /** Text/icons drawn on `primary`. */
  "on-primary": Hex;
  /** Decorative highlight fill (large shapes, glows) - never small text. */
  accent: Hex;
  /** Text/icons drawn on `accent`. */
  "on-accent": Hex;
  /** Gold that is safe for text on `bg` (WCAG AA). */
  "accent-ink": Hex;
};

/**
 * Chart colours (Insights). `1`–`8` name the series in this fixed order, never
 * cycled and never by rank. `phase-1`–`phase-4` are the journey's phases
 * (looking → booking → paying → paid), one hue from faint to strong.
 * `heat` is the strong end of the busy-hours and year-at-a-glance shading,
 * which fades into `surface`.
 */
export type ChartTokens = Record<"1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "phase-1" | "phase-2" | "phase-3" | "phase-4" | "heat", Hex>;

export const themeConfig = {
  /** Fixed brand colours that do not change with the theme (logo, illustrations). */
  brand: {
    indigo: "#16003B",
    gold: "#F6AC0B",
    /** Text on the fixed indigo bands (final call to action) in both themes. */
    ivory: "#FFFBF2",
    /** Secondary text on indigo bands (11.5:1 on `indigo`). */
    lavender: "#CFC4E6",
    /** WhatsApp button fill; white icon on it passes the 3:1 contrast needed for icons. */
    whatsapp: "#1DA851",
    /** Payment gateways' marks in "Secure payments by …" (their own brand colours, drawn on a white tile in both themes). */
    phonepe: "#5F259F",
    razorpay: "#0C2451",
  },
  /** The nine grahas in the hero's orbit illustration, roughly their traditional colours. */
  graha: {
    surya: "#F6AC0B",
    chandra: "#E9E4F5",
    mangal: "#E0533D",
    budh: "#3FAE6A",
    guru: "#F2C14E",
    shukra: "#F4D8E8",
    shani: "#5B6CC9",
    rahu: "#7A6699",
    ketu: "#A8826F",
  },
  colors: {
    /** "Dawn" - ivory and indigo. */
    light: {
      bg: "#FFFBF2",
      surface: "#FFFFFF",
      subtle: "#F7F0E1",
      fg: "#16003B",
      muted: "#5B4E72",
      border: "#E6DCCB",
      primary: "#2A0F5C",
      "on-primary": "#FFFBF2",
      accent: "#F6AC0B",
      "on-accent": "#16003B",
      "accent-ink": "#8A5A00",
    },
    /** "Midnight" - night-sky indigo and gold. */
    dark: {
      bg: "#0B0420",
      surface: "#160A33",
      subtle: "#110629",
      fg: "#F8F1E3",
      muted: "#B9AED0",
      border: "#2D1D55",
      primary: "#F6AC0B",
      "on-primary": "#16003B",
      accent: "#B9A7E8",
      "on-accent": "#0B0420",
      "accent-ink": "#F6AC0B",
    },
  } satisfies Record<"light" | "dark", ColorTokens>,
  /**
   * Chart colours, light and dark: the same eight hues in the same order,
   * each stepped for its theme's `surface`. Checked with the data-viz
   * palette validator (2026-12-16):
   * - The series pass the lightness band, chroma floor and the colour-blind
   *   and normal-vision separation between neighbours in both themes.
   * - In light, gold, magenta, orange and aqua sit under 3:1 on white, and in
   *   dark 7↔8 sit in the colour-blind floor band. So every chart has a
   *   legend or direct labels and a "Show as table" view.
   * - The phases pass the ordinal checks (one hue, steps ≥ 0.06 apart in
   *   lightness, the faint end ≥ 2:1 on `surface`).
   * `theme.config.test.ts` keeps the order and the phases' contrast.
   */
  chart: {
    light: {
      "1": "#6a4ce2",
      "2": "#f2a600",
      "3": "#ee7fac",
      "4": "#008a17",
      "5": "#257de0",
      "6": "#f47230",
      "7": "#00b894",
      "8": "#ec4647",
      "phase-1": "#aea1d6",
      "phase-2": "#8e7dc7",
      "phase-3": "#6850b3",
      "phase-4": "#3d1f9e",
      heat: "#3d1f9e",
    },
    dark: {
      "1": "#9887ef",
      "2": "#d28e05",
      "3": "#e24d8b",
      "4": "#0aac23",
      "5": "#338ced",
      "6": "#e76624",
      "7": "#00a888",
      "8": "#eb6263",
      "phase-1": "#7b5321",
      "phase-2": "#9c6b1b",
      "phase-3": "#c58814",
      "phase-4": "#f6ac0b",
      heat: "#f6ac0b",
    },
  } satisfies Record<"light" | "dark", ChartTokens>,
} as const;
