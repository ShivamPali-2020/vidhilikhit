import { astroConfig } from "@/config/astro.config";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import type { Locale, RashifalYearReading } from "@/types";
import { generateRashifalYear } from "./rashifal-year";
import { rashifalWords } from "./rashifal-words";

/** One build calculates each year once per language, however many pages show it. */
const cache = new Map<string, Promise<RashifalYearReading[]>>();

/** All twelve rashis' readings for a year. */
export const buildRashifalYear = (year: number, locale: Locale): Promise<RashifalYearReading[]> => {
  const key = `${year}:${locale}`;
  let readings = cache.get(key);
  if (!readings) {
    readings = Promise.all([getAstroNames(locale), getRashifalTemplates(locale)]).then(([names, templates]) =>
      generateRashifalYear(year, rashifalWords(locale, names, templates), {
        timeZone: astroConfig.timeZone,
        nodeType: astroConfig.nodeType,
      }),
    );
    cache.set(key, readings);
  }
  return readings;
};
