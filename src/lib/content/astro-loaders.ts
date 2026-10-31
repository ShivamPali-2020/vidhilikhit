import publishedRashifal from "@/generated/rashifal.json";
import type { AstroNames, Locale, RashifalTemplates } from "@/types";
import { mergePatch } from "./patch";

/**
 * Loads the astrology vocabulary and the Rashifal text library (with the
 * dashboard's published changes) for one language. Safe in the browser (each language becomes its own small chunk,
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

/** Rashifal passages in one language, with the changes published from the dashboard (`rashifal:<lang>`). */
export const loadRashifalTemplates = async (locale: Locale): Promise<RashifalTemplates> =>
  mergePatch(await templates[locale](), (publishedRashifal as Partial<Record<Locale, unknown>>)[locale]);

/** The repo's own Rashifal passages, without published changes (the dashboard edits over these). */
export const loadSeedRashifalTemplates = (locale: Locale): Promise<RashifalTemplates> => templates[locale]();
