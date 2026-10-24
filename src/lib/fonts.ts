import { Cormorant_Garamond, Mukta, Tiro_Devanagari_Hindi, Tiro_Devanagari_Marathi } from "next/font/google";

/**
 * Site fonts, self-hosted at build time by `next/font`.
 *
 * - Cormorant Garamond: display headings (close to the logo's serif).
 * - Tiro Devanagari Hindi / Marathi: the same role for हिंदी / मराठी headings.
 * - Mukta: body text, with Latin and Devanagari in one family.
 *
 * Tailwind maps them to `font-display` and `font-sans` (tailwind.config.ts).
 */
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const mukta = Mukta({
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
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
