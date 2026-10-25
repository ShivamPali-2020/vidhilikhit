import { astroConfig } from "@/config/astro.config";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";
import { generateRashifal } from "./rashifal";
import { todayIn } from "./rashifal-periods";
import { rashifalWords } from "./rashifal-words";

/** One build calculates each period once per language, however many pages show it. */
const cache = new Map<string, Promise<RashifalReading[]>>();

/** All twelve readings for a period as of the build day (Indian Standard Time). */
export const buildRashifal = (period: RashifalPeriod, locale: Locale): Promise<RashifalReading[]> => {
  const today = todayIn(astroConfig.timeZone);
  const key = `${period}:${locale}:${today}`;
  let readings = cache.get(key);
  if (!readings) {
    readings = Promise.all([getAstroNames(locale), getRashifalTemplates(locale)]).then(([names, templates]) =>
      generateRashifal(period, today, rashifalWords(locale, names, templates), {
        timeZone: astroConfig.timeZone,
        nodeType: astroConfig.nodeType,
      }),
    );
    cache.set(key, readings);
  }
  return readings;
};
