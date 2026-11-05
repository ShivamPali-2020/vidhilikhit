import type { AstroNames, Locale, RashifalTemplates } from "@/types";

/**
 * Loads the astrology vocabulary and the Rashifal text library for one
 * language. Safe in the browser (each language becomes its own small chunk,
 * fetched only when a page recalculates). Validation runs at build time in
 * `get-astro-content.ts` and the content tests.
 */
const names: Record<Locale, () => Promise<AstroNames>> = {
  en: () => import("@/content/en/astro.json").then((m) => m.default),
  hi: () => import("@/content/hi/astro.json").then((m) => m.default),
  mr: () => import("@/content/mr/astro.json").then((m) => m.default),
};

const templates: Record<Locale, () => Promise<RashifalTemplates>> = {
  en: () => import("@/content/en/rashifal.json").then((m) => m.default),
  hi: () => import("@/content/hi/rashifal.json").then((m) => m.default),
  mr: () => import("@/content/mr/rashifal.json").then((m) => m.default),
};

/** Planet, sign, nakshatra… names in one language. */
export const loadAstroNames = (locale: Locale): Promise<AstroNames> => names[locale]();

/** Rashifal passages in one language (`src/content/<lang>/rashifal.json`). */
export const loadRashifalTemplates = (locale: Locale): Promise<RashifalTemplates> => templates[locale]();
