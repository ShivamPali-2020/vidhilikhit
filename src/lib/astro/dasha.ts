import type { DashaPeriod, GrahaId, MahaDasha } from "@/types";
import { at } from "@/lib/utils/at";
import { DAY_MS } from "./angles";
import { DASHA_ORDER, DASHA_YEARS, nakshatraOf } from "./zodiac";

/** The nine lords in Vimshottari order, starting from `lord`. */
const sequenceFrom = (lord: GrahaId): GrahaId[] => {
  const start = DASHA_ORDER.indexOf(lord);
  return DASHA_ORDER.map((_, i) => at(DASHA_ORDER, (start + i) % 9));
};

/**
 * Vimshottari dasha from the Moon's sidereal longitude at birth.
 *
 * The first mahadasha belongs to the lord of the Moon's nakshatra; the part of
 * the nakshatra the Moon has already crossed counts as time already spent in
 * it, so the first period begins before birth. Each mahadasha holds nine
 * antardashas in the same order, sized years(maha) × years(antar) / 120.
 */
export const vimshottari = (moonLongitude: number, birth: Date, yearDays: number): MahaDasha[] => {
  const { index, progress } = nakshatraOf(moonLongitude);
  const lords = sequenceFrom(at(DASHA_ORDER, index % 9));
  const yearMs = yearDays * DAY_MS;
  let cursor = birth.getTime() - progress * DASHA_YEARS[at(lords, 0)] * yearMs;

  return lords.map((lord) => {
    const start = cursor;
    const mahaYears = DASHA_YEARS[lord];
    let antarCursor = start;
    const antardashas: DashaPeriod[] = sequenceFrom(lord).map((sub) => {
      const antarStart = antarCursor;
      antarCursor += ((mahaYears * DASHA_YEARS[sub]) / 120) * yearMs;
      return { lord: sub, start: new Date(antarStart).toISOString(), end: new Date(antarCursor).toISOString() };
    });
    cursor += mahaYears * yearMs;
    return { lord, start: new Date(start).toISOString(), end: new Date(cursor).toISOString(), antardashas };
  });
};

/** The period running at `at`, if any. */
export const activePeriod = <T extends DashaPeriod>(periods: readonly T[], at: Date): T | undefined => {
  const time = at.toISOString();
  return periods.find((period) => period.start <= time && time < period.end);
};
