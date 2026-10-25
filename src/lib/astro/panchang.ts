import { Body, Observer, SearchMoonPhase, SearchRiseSet } from "astronomy-engine";
import type { GeoPlace, Panchang, PanchangLimbs, PanchangSpan, TimeRange } from "@/types";
import { DAY_MS, NAKSHATRA_SPAN, norm180, norm360 } from "./angles";
import { siderealLongitude } from "./positions";
import { localDateKey, localParts, weekdayOf, zonedTimeToUtc } from "./time";
import { at } from "@/lib/utils/at";
import { rashiOf } from "./zodiac";

/**
 * Panchang: the five limbs of the Hindu day (tithi, vara, nakshatra, yoga,
 * karana), sunrise and sunset, the lunar month and the daily inauspicious
 * periods. The Hindu day runs from sunrise to the next sunrise.
 */

/** Moon − Sun elongation; tithis are 12° steps of it, karanas 6°. */
const elongation = (at: Date): number => norm360(siderealLongitude("moon", at) - siderealLongitude("sun", at));
const moonLongitude = (at: Date): number => siderealLongitude("moon", at);
/** Sun + Moon; yogas are 13°20′ steps of the sum. */
const yogaSum = (at: Date): number => norm360(siderealLongitude("sun", at) + siderealLongitude("moon", at));

/**
 * Karana from the elongation's half-tithi number k (0–59): k = 0 is Kimstughna,
 * 1–56 cycle through the seven movable karanas (Bava … Vishti), and the last
 * three are Shakuni, Chatushpada and Naga.
 */
const karanaFromHalfTithi = (k: number): number => (k === 0 ? 10 : k <= 56 ? (k - 1) % 7 : k - 50);

/** The five limbs at one moment (also used for the moment of birth). */
export const panchangLimbs = (at: Date, timeZone: string): PanchangLimbs => {
  const sun = siderealLongitude("sun", at);
  const moon = siderealLongitude("moon", at);
  const gap = norm360(moon - sun);
  return {
    tithi: Math.floor(gap / 12),
    nakshatra: Math.floor(moon / NAKSHATRA_SPAN),
    yoga: Math.floor(norm360(sun + moon) / NAKSHATRA_SPAN),
    karana: karanaFromHalfTithi(Math.floor(gap / 6)),
    vara: weekdayOf(localDateKey(at, timeZone)),
  };
};

/**
 * When a steadily increasing angle next reaches `target` degrees. Steps by the
 * remaining distance over the average rate; the true rate varies by a few
 * percent, so each step cuts the error ~10× and a handful reach a second.
 */
const nextCrossing = (angleAt: (at: Date) => number, target: number, from: Date, degreesPerDay: number): Date => {
  let time = from.getTime() + (norm360(target - angleAt(from)) / degreesPerDay) * DAY_MS;
  for (let i = 0; i < 12; i++) {
    const remaining = norm180(target - angleAt(new Date(time)));
    if (Math.abs(remaining) < 1e-5) break;
    time += (remaining / degreesPerDay) * DAY_MS;
  }
  return new Date(time);
};

/**
 * Every value a limb takes between sunrise and the next sunrise: the one
 * running at sunrise and any that begin before the next sunrise.
 */
const spansUntil = (
  angleAt: (at: Date) => number,
  step: number,
  count: number,
  degreesPerDay: number,
  start: Date,
  end: Date,
  toIndex: (raw: number) => number = (raw) => raw,
): PanchangSpan[] => {
  const spans: PanchangSpan[] = [];
  let cursor = start;
  let raw = Math.floor(angleAt(start) / step) % count;
  for (let guard = 0; guard < 4; guard++) {
    const ends = nextCrossing(angleAt, ((raw + 1) % count) * step, cursor, degreesPerDay);
    const endsToday = ends.getTime() < end.getTime();
    spans.push({ index: toIndex(raw), end: endsToday ? ends.toISOString() : null });
    if (!endsToday) break;
    cursor = new Date(ends.getTime() + 60_000);
    raw = (raw + 1) % count;
  }
  return spans;
};

/** Day part (1–8) of Rahu Kaal, Yamaganda and Gulika for each weekday, Sunday first. */
const RAHU_PART = [8, 2, 7, 5, 6, 4, 3];
const YAMAGANDA_PART = [5, 4, 3, 2, 1, 7, 6];
const GULIKA_PART = [7, 6, 5, 4, 3, 2, 1];

/** The n-th (1-based) of eight equal parts of daytime. */
const dayPart = (sunrise: Date, sunset: Date, part: number): TimeRange => {
  const length = (sunset.getTime() - sunrise.getTime()) / 8;
  const start = sunrise.getTime() + (part - 1) * length;
  return { start: new Date(start).toISOString(), end: new Date(start + length).toISOString() };
};

const riseSet = (body: Body, observer: Observer, direction: 1 | -1, from: Date, days = 1.2): Date | null =>
  SearchRiseSet(body, observer, direction, from, days)?.date ?? null;

/** New moons just before and after a moment. */
const boundingNewMoons = (at: Date): [Date, Date] => {
  const previous = SearchMoonPhase(0, at, -32)!.date;
  const next = SearchMoonPhase(0, at, 32)!.date;
  return [previous, next];
};

/**
 * Panchang for a local date at a place. Uses astronomy-engine's sunrise
 * (upper limb with standard refraction, as Drik panchangs do).
 */
export const calculatePanchang = (date: string, place: GeoPlace): Panchang => {
  const observer = new Observer(place.latitude, place.longitude, 0);
  const midnight = zonedTimeToUtc(date, "00:00", place.timeZone);
  // Near the poles the Sun may not rise; fall back to local 6:00 and 18:00 so the page still works.
  const sunrise = riseSet(Body.Sun, observer, 1, midnight) ?? new Date(midnight.getTime() + DAY_MS / 4);
  const sunset = riseSet(Body.Sun, observer, -1, sunrise) ?? new Date(midnight.getTime() + (3 * DAY_MS) / 4);
  const nextSunrise = riseSet(Body.Sun, observer, 1, sunset) ?? new Date(sunrise.getTime() + DAY_MS);
  const nextMidnight = new Date(midnight.getTime() + DAY_MS);
  const moonrise = riseSet(Body.Moon, observer, 1, midnight, 1);
  const moonset = riseSet(Body.Moon, observer, -1, midnight, 1);

  const vara = weekdayOf(date);
  const tithis = spansUntil(elongation, 12, 30, 12.19, sunrise, nextSunrise);
  const nakshatras = spansUntil(moonLongitude, NAKSHATRA_SPAN, 27, 13.18, sunrise, nextSunrise);
  const yogas = spansUntil(yogaSum, NAKSHATRA_SPAN, 27, 14.17, sunrise, nextSunrise);
  const karanas = spansUntil(elongation, 6, 60, 12.19, sunrise, nextSunrise, karanaFromHalfTithi);

  // Amanta month: named after the sign the Sun is in at the new moon that starts it
  // (Sun in Pisces → Chaitra). No sign change between two new moons makes it adhika.
  const [previousNewMoon, nextNewMoon] = boundingNewMoons(sunrise);
  const sunAtStart = rashiOf(siderealLongitude("sun", previousNewMoon));
  const sunAtEnd = rashiOf(siderealLongitude("sun", nextNewMoon));
  const month = (sunAtStart + 1) % 12;
  const krishna = at(tithis, 0).index >= 15;
  const purnimantaMonth = krishna ? (month + 1) % 12 : month;

  // Shaka years begin at Chaitra (Gudi Padwa); January–April dates in Pausha, Magha or Phalguna still belong to the previous year.
  const { year, month: civilMonth } = localParts(sunrise, place.timeZone);
  const shakaYear = civilMonth <= 4 && month >= 9 ? year - 79 : year - 78;

  const half = (sunset.getTime() - sunrise.getTime()) / 30;
  const noon = (sunrise.getTime() + sunset.getTime()) / 2;

  return {
    date,
    place,
    sunrise: sunrise.toISOString(),
    sunset: sunset.toISOString(),
    nextSunrise: nextSunrise.toISOString(),
    moonrise: moonrise && moonrise < nextMidnight ? moonrise.toISOString() : null,
    moonset: moonset && moonset < nextMidnight ? moonset.toISOString() : null,
    vara,
    tithis,
    nakshatras,
    yogas,
    karanas,
    month,
    purnimantaMonth,
    adhika: sunAtStart === sunAtEnd,
    shakaYear,
    vikramYear: shakaYear + 135,
    sunRashi: rashiOf(siderealLongitude("sun", sunrise)),
    moonRashi: rashiOf(siderealLongitude("moon", sunrise)),
    rahuKaal: dayPart(sunrise, sunset, at(RAHU_PART, vara)),
    yamaganda: dayPart(sunrise, sunset, at(YAMAGANDA_PART, vara)),
    gulika: dayPart(sunrise, sunset, at(GULIKA_PART, vara)),
    // Abhijit: the 8th of fifteen daytime muhurtas, centred on local noon.
    abhijit: { start: new Date(noon - half).toISOString(), end: new Date(noon + half).toISOString() },
  };
};
