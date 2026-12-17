import { grahaColors, grahaNumbers } from "@/config/horoscope.config";
import type {
  AreaReading,
  LifeArea,
  NodeType,
  RashifalYearReading,
  RashifalYearSky,
  SaturnPhase,
  SkyEvent,
  YearGraha,
  YearMonthSky,
  YearStay,
} from "@/types";
import { at } from "@/lib/utils/at";
import { grahaMotion, siderealLongitude } from "./positions";
import {
  AREA_HOUSES,
  AREAS,
  HARD_HOUSES,
  band,
  changeDate,
  clampScore,
  houseScore,
  pick,
  slowNudges,
  type RashifalWords,
} from "./rashifal";
import { addDays, zonedTimeToUtc } from "./time";
import { houseFrom, rashiOf, signLord } from "./zodiac";

/**
 * A year's Rashifal (docs/astro-engine/SKILL.md → Rashifal → The year): the
 * slow grahas' stays with their dates (Jupiter, Saturn, Rahu with Ketu
 * opposite), Jupiter's and Saturn's stations, Saturn's hard stretches (Sade
 * Sati, Kantaka and Ashtama Shani), the four areas for the year and the best
 * and careful months. Passages come from the monthly text library (they're
 * written for any length of time); the page's own words are in
 * `horoscope-year.json`.
 */

const YEAR_GRAHAS: readonly YearGraha[] = ["jupiter", "saturn", "rahu"];
const STATION_GRAHAS = ["jupiter", "saturn"] as const;

/** Sky facts for a year: computed once and shared by all twelve rashis. */
export const rashifalYearSky = (year: number, timeZone: string, nodeType: NodeType): RashifalYearSky => {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const noon = (date: string) => zonedTimeToUtc(date, "12:00", timeZone);
  const days: string[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) days.push(date);
  const samples = [addDays(first, -1), ...days].map(noon);

  const stays: YearStay[] = [];
  const stations: SkyEvent[] = [];
  for (const graha of YEAR_GRAHAS) {
    let current: YearStay = { graha, rashi: rashiOf(siderealLongitude(graha, at(samples, 1), nodeType)), start: first, end: last };
    let previous = grahaMotion(graha, at(samples, 0), nodeType);
    for (let i = 1; i < samples.length; i++) {
      const before = at(samples, i - 1);
      const sample = at(samples, i);
      const motion = grahaMotion(graha, sample, nodeType);
      const fromSign = rashiOf(previous.longitude);
      const toSign = rashiOf(motion.longitude);
      if (fromSign !== toSign && i > 1) {
        const date = changeDate(before, sample, (when) => rashiOf(siderealLongitude(graha, when, nodeType)) !== fromSign, timeZone);
        stays.push({ ...current, end: addDays(date, -1) });
        current = { graha, rashi: toSign, start: date, end: last };
      }
      if ((STATION_GRAHAS as readonly string[]).includes(graha) && Math.sign(previous.speed) !== Math.sign(motion.speed)) {
        const turningRetro = motion.speed < 0;
        const date = changeDate(before, sample, (when) => grahaMotion(graha, when, nodeType).speed < 0 === turningRetro, timeZone);
        if (date >= first && date <= last) stations.push({ kind: turningRetro ? "retrograde" : "direct", graha, date, rashi: toSign });
      }
      previous = motion;
    }
    stays.push(current);
  }

  const months: YearMonthSky[] = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    const when = noon(`${month}-15`);
    const sign = (id: "sun" | "jupiter" | "saturn" | "venus" | "mars") => rashiOf(siderealLongitude(id, when, nodeType));
    return { month, sun: sign("sun"), jupiter: sign("jupiter"), saturn: sign("saturn"), venus: sign("venus"), mars: sign("mars") };
  });

  return { year, stays, stations: stations.sort((a, b) => a.date.localeCompare(b.date)), months };
};

const PHASES: Partial<Record<number, SaturnPhase>> = { 12: "rising", 1: "peak", 2: "setting", 4: "kantaka", 8: "ashtama" };
/** How a slow graha's house leans for the year's tone: good +1, hard −1. */
const JUPITER_TONE = (house: number) => ([2, 5, 7, 9, 11].includes(house) ? 1 : [8, 12].includes(house) ? -1 : 0);
const SATURN_TONE = (house: number) => ([3, 6, 11].includes(house) ? 1 : [1, 2, 4, 8, 12].includes(house) ? -1 : 0);

/**
 * A year's lean for one area from Jupiter's and Saturn's houses (Venus and
 * Mars go round every house in a year, so they even out): Jupiter helps the
 * area's own houses and good houses, Saturn helps from the 3rd, 6th and 11th
 * and weighs on the Sade Sati, Kantaka and Ashtama houses and the area's own.
 */
const yearLean = (area: LifeArea, jupiter: number, saturn: number): number => {
  const { up, down } = AREA_HOUSES[area];
  const fromJupiter = up.includes(jupiter) ? 0.5 : down.includes(jupiter) || [8, 12].includes(jupiter) ? -0.5 : JUPITER_TONE(jupiter) > 0 ? 0.25 : 0;
  const fromSaturn = [3, 6, 11].includes(saturn) ? 0.5 : [1, 2, 4, 8, 12].includes(saturn) ? -0.5 : up.includes(saturn) ? -0.25 : 0;
  return fromJupiter + fromSaturn;
};

const daysIn = (stay: Pick<YearStay, "start" | "end">) =>
  Math.round((Date.parse(`${stay.end}T00:00:00Z`) - Date.parse(`${stay.start}T00:00:00Z`)) / 86_400_000) + 1;

/** One rashi's year (0 = Mesh) from the year's sky. */
export const composeYear = (sky: RashifalYearSky, rashi: number, words: RashifalWords): RashifalYearReading => {
  const { templates, names } = words;
  const houseOf = (sign: number) => houseFrom(rashi, sign);
  const passages: Record<YearGraha, readonly string[]> = {
    jupiter: templates.monthly.jupiter,
    saturn: templates.monthly.saturn,
    rahu: templates.monthly.rahu,
  };
  const stays = sky.stays.map((stay) => {
    const house = houseOf(stay.rashi);
    return { ...stay, house, text: at(passages[stay.graha], house - 1) };
  });

  const stations = sky.stations.map((event) => {
    const house = houseOf(event.rashi);
    return words.templates.events[event.kind]
      .replace("{graha}", names.grahas[event.graha].name)
      .replace("{day}", words.formatDay(event.date))
      .replace("{ordinal}", at(names.ordinals, house - 1))
      .replace("{theme}", at(names.houseThemes, house - 1));
  });

  // Saturn's hard stretches, merged across stays (Sade Sati's phases can follow each other).
  const saturnPhases = stays
    .filter((stay) => stay.graha === "saturn" && PHASES[stay.house])
    .map((stay) => ({ phase: PHASES[stay.house] as SaturnPhase, start: stay.start, end: stay.end }));

  // The year's tone: Jupiter's and Saturn's houses, weighted by how long each stays.
  const tone = stays.reduce((sum, stay) => {
    const lean = stay.graha === "jupiter" ? JUPITER_TONE(stay.house) : stay.graha === "saturn" ? SATURN_TONE(stay.house) : 0;
    return sum + (lean * daysIn(stay)) / 365;
  }, 0);

  // Areas: Jupiter's and Saturn's lean through the months, doubled because a year is their scale.
  const seed = `year:${sky.year}:${rashi}`;
  const areas = Object.fromEntries(
    AREAS.map((area) => {
      const lean = sky.months.reduce((sum, month) => sum + yearLean(area, houseOf(month.jupiter), houseOf(month.saturn)), 0);
      const score = clampScore(3 + (2 * lean) / sky.months.length);
      return [area, { score, text: pick(templates.areas[area][band(score)], `${seed}:${area}`) } satisfies AreaReading];
    }),
  ) as Record<LifeArea, AreaReading>;

  // Months: the Sun's house that month plus the slow grahas' nudges (Venus and Mars count here), over the four areas.
  const scored = sky.months.map((month) => {
    const nudges = slowNudges({ jupiter: houseOf(month.jupiter), saturn: houseOf(month.saturn), venus: houseOf(month.venus), mars: houseOf(month.mars) });
    const sunHouse = houseOf(month.sun);
    const score = AREAS.reduce((sum, area: LifeArea) => sum + houseScore(sunHouse, area) + nudges[area], 0);
    return { month: month.month, score, hard: HARD_HOUSES.includes(sunHouse) };
  });
  const ranked = [...scored].sort((a, b) => b.score - a.score || a.month.localeCompare(b.month));
  const bestMonths = ranked.slice(0, 3).map((entry) => entry.month).sort();
  const carefulMonths = ranked
    .filter((entry) => entry.hard)
    .slice(-2)
    .map((entry) => entry.month)
    .sort();

  const lord = signLord(rashi);
  return {
    rashi,
    year: sky.year,
    tone: tone >= 0.5 ? "good" : tone <= -0.5 ? "hard" : "mixed",
    stays,
    stations,
    saturnPhases,
    areas,
    bestMonths,
    carefulMonths,
    luckyColor: pick(grahaColors[lord], `${seed}:color`),
    luckyNumber: grahaNumbers[lord],
  };
};

/** All twelve rashis' years. */
export const generateRashifalYear = (
  year: number,
  words: RashifalWords,
  options: { timeZone: string; nodeType: NodeType },
): RashifalYearReading[] => {
  const sky = rashifalYearSky(year, options.timeZone, options.nodeType);
  return Array.from({ length: 12 }, (_, rashi) => composeYear(sky, rashi, words));
};
