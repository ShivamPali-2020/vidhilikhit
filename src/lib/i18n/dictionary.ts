import type { Locale, UiDictionary } from "@/types";

/**
 * Interface labels per language. Imported statically so each page only bundles
 * what it renders; the files are small.
 */
const dictionaries: Record<Locale, () => Promise<UiDictionary>> = {
  en: () => import("@/content/en/ui.json").then((m) => m.default),
  hi: () => import("@/content/hi/ui.json").then((m) => m.default),
  mr: () => import("@/content/mr/ui.json").then((m) => m.default),
};

/** Loads the interface labels for one language. */
export const getDictionary = (locale: Locale): Promise<UiDictionary> => dictionaries[locale]();
