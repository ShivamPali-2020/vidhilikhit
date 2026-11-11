import { Plus_Jakarta_Sans, Poppins } from "next/font/google";

/**
 * Site fonts, self-hosted at build time by `next/font`.
 *
 * - Plus Jakarta Sans: headings (Latin). A variable font, so every weight is one file.
 * - Poppins: body text in Latin and Devanagari, and Hindi/Marathi headings
 *   (headings fall through to it for Devanagari letters, which Jakarta lacks).
 *
 * `subsets` decides which files are *preloaded*; every script stays declared,
 * so Poppins's Devanagari files still load as soon as Hindi or Marathi text
 * (or the ₹ sign) appears - their `unicode-range` tells the browser when.
 * Preloading only Latin keeps the first paint fast on slow phone networks.
 *
 * Tailwind maps them to `font-display` and `font-sans` (tailwind.config.ts).
 */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-poppins",
  display: "swap",
});

/** Class names that define all font CSS variables; put on `<html>`. */
export const fontVariables = [jakarta, poppins].map((font) => font.variable).join(" ");
