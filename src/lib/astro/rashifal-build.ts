import { astroConfig } from "@/config/astro.config";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import { publishedChanges } from "@/lib/content/published";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";
import { generateRashifal } from "./rashifal";
import { applyOverrides, type RashifalOverride } from "./rashifal-overrides";
import { todayIn } from "./rashifal-periods";
import { rashifalWords } from "./rashifal-words";

/** One build calculates each period once per language, however many pages show it. */
const cache = new Map<string, Promise<RashifalReading[]>>();

/** Siddhesh's own readings fetched before the build. */
const overrides = (): RashifalOverride[] => {
  const rows = publishedChanges("rashifal_overrides");
  return Array.isArray(rows) ? (rows as RashifalOverride[]) : [];
};

/** All twelve readings for a period as of the build day (Indian Standard Time), with Siddhesh's own where he wrote them. */
export const buildRashifal = (period: RashifalPeriod, locale: Locale): Promise<RashifalReading[]> => {
  const today = todayIn(astroConfig.timeZone);
  const key = `${period}:${locale}:${today}`;
  let readings = cache.get(key);
  if (!readings) {
    readings = Promise.all([getAstroNames(locale), getRashifalTemplates(locale)]).then(([names, templates]) =>
      applyOverrides(
        generateRashifal(period, today, rashifalWords(locale, names, templates), {
          timeZone: astroConfig.timeZone,
          nodeType: astroConfig.nodeType,
        }),
        overrides(),
        locale,
      ),
    );
    cache.set(key, readings);
  }
  return readings;
};
