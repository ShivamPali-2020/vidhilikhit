import { siderealLongitude } from "./positions";
import { zonedTimeToUtc } from "./time";
import { rashiOf } from "./zodiac";

/**
 * "Find my rashi": the Moon sign (rashi, 0 = Mesh … 11 = Meen) from a birth
 * date, place and, if known, time. Without a time the whole day is checked:
 * the Moon changes sign about every two and a half days (never twice in a
 * day), so it's one rashi, or two with the local time the Moon moved on.
 */
export type RashiFinding = { rashi: number } | { first: number; second: number; changeAt: string };

const LAST_MINUTE = 23 * 60 + 59;

const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The Moon's rashi at a local wall-clock time on `date` in `timeZone`. */
const moonRashiAt = (date: string, minutes: number, timeZone: string): number =>
  rashiOf(siderealLongitude("moon", zonedTimeToUtc(date, clock(minutes), timeZone)));

/** The rashi for a birth date (`YYYY-MM-DD`), time (`HH:MM`, or null when not known) and the place's time zone. */
export const findMoonRashi = (date: string, time: string | null, timeZone: string): RashiFinding => {
  if (time) {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return { rashi: moonRashiAt(date, hour * 60 + minute, timeZone) };
  }
  const first = moonRashiAt(date, 0, timeZone);
  const second = moonRashiAt(date, LAST_MINUTE, timeZone);
  if (first === second) return { rashi: first };
  // The first minute already in the second rashi (born before it: the first).
  let before = 0;
  let after = LAST_MINUTE;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (moonRashiAt(date, middle, timeZone) === first) before = middle;
    else after = middle;
  }
  return { first, second, changeAt: clock(after) };
};
