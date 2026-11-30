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
} as const;
