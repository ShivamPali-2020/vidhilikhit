import { MakeTime } from "astronomy-engine";
import { grahaColors, grahaNumbers } from "@/config/horoscope.config";
import type {
  AreaReading,
  AstroNames,
  GrahaId,
  LifeArea,
  NodeType,
  RashifalPeriod,
  RashifalReading,
  RashifalSky,
  RashifalTemplates,
  SkyEvent,
} from "@/types";
import { NAKSHATRA_SPAN } from "./angles";
import { GRAHAS, grahaMotion, siderealLongitude } from "./positions";
import { periodRange } from "./rashifal-periods";
import { addDays, localDateKey, weekdayOf, zonedTimeToUtc } from "./time";
import { at } from "@/lib/utils/at";
import { houseFrom, rashiOf, signLord, weekdayLord } from "./zodiac";

/**
 * Rashifal generator (docs/PLAN.md §7). Every reading comes from real
 * positions: the Moon's house from the rashi for days and weeks, the Sun,
 * Jupiter, Saturn and Rahu for months, plus any graha changing sign or
 * direction in the period. Passages come from the text library and are
 * picked deterministically, so a reading never changes on refresh.
 */

/** Grahas whose sign changes are reported (the Moon changes daily, so it is left out). */
const EVENT_GRAHAS = GRAHAS.filter((id) => id !== "moon" && id !== "ketu");
/** Grahas whose stations (turning retrograde or direct) are reported. */
const STATION_GRAHAS: readonly GrahaId[] = ["mars", "mercury", "jupiter", "venus", "saturn"];

/** Narrows the moment a sign or direction changes between two noons to its local date. */
export const changeDate = (from: Date, to: Date, changed: (at: Date) => boolean, timeZone: string): string => {
  let low = from.getTime();
  let high = to.getTime();
  for (let i = 0; i < 16; i++) {
    const middle = (low + high) / 2;
    if (changed(new Date(middle))) high = middle;
    else low = middle;
  }
  return localDateKey(new Date(high), timeZone);
};

/** Sky facts for a period: computed once and shared by all twelve rashis. */
export const rashifalSky = (
  period: RashifalPeriod,
  today: string,
  timeZone: string,
  nodeType: NodeType,
): RashifalSky => {
  const { key, start, end } = periodRange(period, today);
  const noon = (date: string) => zonedTimeToUtc(date, "12:00", timeZone);

  const days: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) days.push(date);
  const moonByDay = days.map((date) => ({ date, rashi: rashiOf(siderealLongitude("moon", noon(date))) }));

  const first = MakeTime(noon(start));
  const signs = Object.fromEntries(GRAHAS.map((id) => [id, rashiOf(siderealLongitude(id, first, nodeType))])) as Record<
    GrahaId,
    number
  >;

  // Daily samples from the noon before the period to its last noon; a change between two samples is an event.
  const events: SkyEvent[] = [];
  const samples = [addDays(start, -1), ...days].map(noon);
  for (const id of EVENT_GRAHAS) {
    for (let i = 1; i < samples.length; i++) {
      const before = at(samples, i - 1);
      const sample = at(samples, i);
      const previous = grahaMotion(id, before, nodeType);
      const current = grahaMotion(id, sample, nodeType);
      const fromSign = rashiOf(previous.longitude);
      const toSign = rashiOf(current.longitude);
      if (fromSign !== toSign) {
        const date = changeDate(
          before,
          sample,
          (when) => rashiOf(siderealLongitude(id, when, nodeType)) !== fromSign,
          timeZone,
        );
        events.push({ kind: "ingress", graha: id, date, rashi: toSign });
      }
      if (STATION_GRAHAS.includes(id) && Math.sign(previous.speed) !== Math.sign(current.speed)) {
        const turningRetro = current.speed < 0;
        const date = changeDate(
          before,
          sample,
          (when) => grahaMotion(id, when, nodeType).speed < 0 === turningRetro,
          timeZone,
        );
        events.push({ kind: turningRetro ? "retrograde" : "direct", graha: id, date, rashi: toSign });
      }
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || GRAHAS.indexOf(a.graha) - GRAHAS.indexOf(b.graha));

  return {
    period,
    key,
    start,
    end,
    moonByDay,
    nakshatra: Math.floor(siderealLongitude("moon", first) / NAKSHATRA_SPAN),
    signs,
    sunEndSign: rashiOf(siderealLongitude("sun", noon(end))),
    events,
  };
};

export { periodRange, todayIn } from "./rashifal-periods";

/** FNV-1a hash: the same text always picks the same passage. */
const hash = (text: string): number => {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
};

export const pick = <T>(options: readonly T[], seed: string): T => at(options, hash(seed) % options.length);

/** Moon (or Sun) transit houses that are good, mixed or hard (classical gochar). */
const GOOD_HOUSES = [1, 3, 6, 7, 10, 11];
export const HARD_HOUSES = [4, 8, 12];
/** Good Moon houses from best to merely good, for picking a week's best days. */
const BEST_DAY_RANK = [11, 10, 3, 6, 1, 7];

/** Houses that lift (+1) or lower (−1) each life area. */
export const AREA_HOUSES: Record<LifeArea, { up: number[]; down: number[] }> = {
  love: { up: [5, 7, 11], down: [6, 8, 12] },
  career: { up: [3, 6, 10, 11], down: [4, 8, 12] },
  health: { up: [1, 3, 6, 11], down: [8, 12] },
  money: { up: [2, 10, 11], down: [8, 12] },
};

export const AREAS: readonly LifeArea[] = ["love", "career", "health", "money"];

/** Score of a transit house for an area, before the slow planets (a hard house is not counted down twice). */
export const houseScore = (house: number, area: LifeArea): number => {
  const { up, down } = AREA_HOUSES[area];
  if (HARD_HOUSES.includes(house)) return 2;
  const base = GOOD_HOUSES.includes(house) ? 4 : 3;
  return base + (up.includes(house) ? 1 : 0) - (down.includes(house) ? 0.5 : 0);
};

/** Half-point nudges from slow transits: Jupiter, Saturn, Venus and Mars houses from the rashi. */
export const slowNudges = (houses: Record<"jupiter" | "saturn" | "venus" | "mars", number>): Record<LifeArea, number> => {
  const jupiterGood = [2, 5, 7, 9, 11].includes(houses.jupiter) ? 0.5 : 0;
  const saturn = [3, 6, 11].includes(houses.saturn) ? 0.5 : [1, 2, 4, 8, 12].includes(houses.saturn) ? -0.5 : 0;
  const venus = [1, 2, 3, 4, 5, 8, 9, 11, 12].includes(houses.venus) ? 0.5 : 0;
  const mars = [3, 6, 11].includes(houses.mars) ? 0.5 : 0;
  return { love: venus + jupiterGood / 2, career: saturn + jupiterGood / 2, health: mars + saturn, money: jupiterGood };
};

/** Meters run 2–5: a hard day reads "take care", never a frightening 1 in every area. */
export const clampScore = (value: number): number => Math.min(5, Math.max(2, Math.round(value)));

/** Turns a score into its band of text. */
export const band = (score: number): "high" | "mid" | "low" => (score >= 4 ? "high" : score === 3 ? "mid" : "low");

/** What a reading needs to put words to the numbers. */
export type RashifalWords = {
  templates: RashifalTemplates;
  names: AstroNames;
  /** Formats a local date for the reader, e.g. "27 October". */
  formatDay: (date: string) => string;
  /** Joins a list for the reader ("Mon, Tue and Fri"). */
  formatList: (items: string[]) => string;
};

/** Fills `{placeholders}` in a template. */
const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

/** Sentences describing the period's sign changes and stations, as seen from a rashi. */
const eventLines = (sky: RashifalSky, rashi: number, words: RashifalWords, only?: readonly GrahaId[]): string[] =>
  sky.events
    .filter((event) => (only ? only.includes(event.graha) : true))
    .map((event) => {
      const house = houseFrom(rashi, event.rashi);
      return fill(words.templates.events[event.kind], {
        graha: words.names.grahas[event.graha].name,
        sign: at(words.names.rashis, event.rashi).name,
        day: words.formatDay(event.date),
        ordinal: at(words.names.ordinals, house - 1),
        theme: at(words.names.houseThemes, house - 1),
      });
    });

/** One finished reading for a rashi (0 = Mesh) from the period's sky. */
export const composeReading = (sky: RashifalSky, rashi: number, words: RashifalWords): RashifalReading => {
  const { templates, names } = words;
  const seed = `${sky.period === "tomorrow" ? "today" : sky.period}:${sky.key}:${rashi}`;
  const houseOf = (sign: number) => houseFrom(rashi, sign);
  const nudges = slowNudges({
    jupiter: houseOf(sky.signs.jupiter),
    saturn: houseOf(sky.signs.saturn),
    venus: houseOf(sky.signs.venus),
    mars: houseOf(sky.signs.mars),
  });

  // Daily and weekly scores follow the Moon; monthly follow the Sun.
  const drivers =
    sky.period === "monthly"
      ? [houseOf(sky.signs.sun), houseOf(sky.sunEndSign)]
      : sky.moonByDay.map((day) => houseOf(day.rashi));
  const areas = Object.fromEntries(
    AREAS.map((area) => {
      const average = drivers.reduce((sum, house) => sum + houseScore(house, area), 0) / drivers.length;
      const score = clampScore(average + nudges[area]);
      return [area, { score, text: pick(templates.areas[area][band(score)], `${seed}:${area}`) } satisfies AreaReading];
    }),
  ) as Record<LifeArea, AreaReading>;

  const paragraphs: string[] = [];
  const firstDay = at(sky.moonByDay, 0);
  if (sky.period === "today" || sky.period === "tomorrow") {
    paragraphs.push(pick(at(templates.daily.moon, houseOf(firstDay.rashi) - 1), seed));
    paragraphs.push(
      fill(templates.daily.nakshatraIntro, {
        nakshatra: at(names.nakshatras, sky.nakshatra),
        note: at(templates.daily.nakshatraNotes, sky.nakshatra),
      }),
    );
    paragraphs.push(at(templates.daily.dayTips, weekdayOf(sky.start)));
  } else if (sky.period === "weekly") {
    paragraphs.push(at(templates.weekly.opening, houseOf(firstDay.rashi) - 1));
    const day = (date: string) => at(names.weekdays, weekdayOf(date));
    // Up to three best days, ranked by the Moon's house (11th, 10th, 3rd and 6th, then 1st and 7th), shown in date order.
    const best = sky.moonByDay
      .filter((entry) => GOOD_HOUSES.includes(houseOf(entry.rashi)))
      .sort((a, b) => BEST_DAY_RANK.indexOf(houseOf(a.rashi)) - BEST_DAY_RANK.indexOf(houseOf(b.rashi)))
      .slice(0, 3)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((entry) => day(entry.date));
    const careful = sky.moonByDay
      .filter((entry) => [8, 12].includes(houseOf(entry.rashi)))
      .map((entry) => day(entry.date));
    const timing = [
      best.length > 0 ? fill(templates.weekly.bestDays, { days: words.formatList(best) }) : null,
      careful.length > 0 ? fill(templates.weekly.carefulDays, { days: words.formatList(careful) }) : null,
    ].filter((line): line is string => line !== null);
    if (timing.length > 0) paragraphs.push(timing.join(" "));
    const events = eventLines(sky, rashi, words);
    paragraphs.push(events.length > 0 ? events.join(" ") : templates.weekly.quiet);
  } else {
    const sunHouse = houseOf(sky.signs.sun);
    const shift = sky.events.find((event) => event.graha === "sun" && event.kind === "ingress");
    paragraphs.push(
      [
        at(templates.monthly.sun, sunHouse - 1),
        shift
          ? fill(templates.monthly.sunShift, {
              day: words.formatDay(shift.date),
              ordinal: at(names.ordinals, houseOf(shift.rashi) - 1),
              theme: at(names.houseThemes, houseOf(shift.rashi) - 1),
            })
          : null,
      ]
        .filter(Boolean)
        .join(" "),
    );
    paragraphs.push(at(templates.monthly.jupiter, houseOf(sky.signs.jupiter) - 1));
    paragraphs.push(at(templates.monthly.saturn, houseOf(sky.signs.saturn) - 1));
    paragraphs.push(at(templates.monthly.rahu, houseOf(sky.signs.rahu) - 1));
    const events = eventLines(sky, rashi, words, ["mars", "mercury", "venus", "jupiter", "saturn", "rahu"]);
    if (events.length > 0) paragraphs.push(events.join(" "));
  }

  // Lucky colour and number: from the rashi's lord, the lord of the first day and the Moon's sign lord.
  const candidates: GrahaId[] = [signLord(rashi), weekdayLord(weekdayOf(sky.start)), signLord(firstDay.rashi)];
  const luckyGraha = pick(candidates, `${seed}:lucky`);

  return {
    rashi,
    period: sky.period,
    key: sky.key,
    start: sky.start,
    end: sky.end,
    paragraphs,
    areas,
    luckyColor: pick(grahaColors[luckyGraha], `${seed}:color`),
    luckyNumber: grahaNumbers[pick(candidates, `${seed}:number`)],
  };
};

/** All twelve readings for a period. */
export const generateRashifal = (
  period: RashifalPeriod,
  today: string,
  words: RashifalWords,
  options: { timeZone: string; nodeType: NodeType },
): RashifalReading[] => {
  const sky = rashifalSky(period, today, options.timeZone, options.nodeType);
  return Array.from({ length: 12 }, (_, rashi) => composeReading(sky, rashi, words));
};
