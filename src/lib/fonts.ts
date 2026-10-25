import { Cormorant_Garamond, Mukta, Tiro_Devanagari_Hindi, Tiro_Devanagari_Marathi } from "next/font/google";

/**
 * Site fonts, self-hosted at build time by `next/font`.
 *
 * - Cormorant Garamond: display headings (close to the logo's serif).
 * - Tiro Devanagari Hindi / Marathi: the same role for हिंदी / मराठी headings.
 * - Mukta: body text, Latin and Devanagari.
 *
 * Only the weights the design uses are included. `subsets` decides which
 * files are *preloaded*; every script stays declared, so Mukta's Devanagari
 * files still load as soon as Hindi or Marathi text appears (their
 * `unicode-range` tells the browser when). Preloading only Latin keeps the
 * first paint fast on slow phone networks.
 *
 * Tailwind maps them to `font-display` and `font-sans` (tailwind.config.ts).
 */
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: "600",
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const mukta = Mukta({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mukta",
  display: "swap",
});

// Devanagari display fonts load only when Devanagari headings are on screen.
const tiroHindi = Tiro_Devanagari_Hindi({
  subsets: ["devanagari"],
  weight: "400",
  variable: "--font-tiro-hi",
  display: "swap",
  preload: false,
});

const tiroMarathi = Tiro_Devanagari_Marathi({
  subsets: ["devanagari"],
  weight: "400",
  variable: "--font-tiro-mr",
  display: "swap",
  preload: false,
});

/** Class names that define all font CSS variables; put on `<html>`. */
export const fontVariables = [cormorant, mukta, tiroHindi, tiroMarathi]
  .map((font) => font.variable)
  .join(" ");
