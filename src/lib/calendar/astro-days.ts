import { astroConfig } from "@/config/astro.config";
import { tithiName } from "@/lib/astro/names";
import { calculatePanchang } from "@/lib/astro/panchang";
import { at } from "@/lib/utils/at";
import type { AstroNames } from "@/types";

/**
 * The Calendar page's astrology layer (docs/dashboard/SKILL.md → Calendar):
 * each day's tithi and nakshatra at sunrise, and Rahu Kaal, at Siddhesh's
 * home town (the Panchang's default place). Loaded only when the layer is
 * on, as the engine is large.
 */

/** The names the layer needs. */
export type AstroDayNames = Pick<AstroNames, "tithis" | "purnima" | "amavasya" | "pakshas" | "nakshatras">;

/** One day: tithi and nakshatra at sunrise, a special moon day, and Rahu Kaal (ISO instants). */
export type AstroDay = {
  tithi: string;
  nakshatra: string;
  /** Full moon, new moon, or Ekadashi (either paksha). */
  moon: "purnima" | "amavasya" | "ekadashi" | null;
  rahu: { start: string; end: string };
};

export const astroDay = (date: string, names: AstroDayNames): AstroDay => {
  const panchang = calculatePanchang(date, astroConfig.defaultPlace);
  const tithi = at(panchang.tithis, 0).index;
  return {
    tithi: tithiName(tithi, names),
    nakshatra: at(names.nakshatras, at(panchang.nakshatras, 0).index),
    moon: tithi === 14 ? "purnima" : tithi === 29 ? "amavasya" : tithi % 15 === 10 ? "ekadashi" : null,
    rahu: panchang.rahuKaal,
  };
};
