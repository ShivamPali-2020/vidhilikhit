import { astroConfig } from "@/config/astro.config";
import { loadAstroNames, loadRashifalTemplates } from "@/lib/content/astro-loaders";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";
import { todayIn } from "./rashifal-periods";

/**
 * Today's readings, calculated in the browser. Pages bake in the readings of
 * the day they were built; when a visitor arrives on a later day, this loads
 * the engine and the text library (once) and writes the current ones.
 */
export const liveRashifal = async (period: RashifalPeriod, locale: Locale): Promise<RashifalReading[]> => {
  const [{ generateRashifal }, { rashifalWords }, names, templates] = await Promise.all([
    import("./rashifal"),
    import("./rashifal-words"),
    loadAstroNames(locale),
    loadRashifalTemplates(locale),
  ]);
  return generateRashifal(period, todayIn(astroConfig.timeZone), rashifalWords(locale, names, templates), {
    timeZone: astroConfig.timeZone,
    nodeType: astroConfig.nodeType,
  });
};
