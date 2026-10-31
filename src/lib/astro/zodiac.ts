import type { Dignity, GrahaId, NakshatraPosition, VisibleGrahaId } from "@/types";
import { at } from "@/lib/utils/at";
import { NAKSHATRA_SPAN, norm360, PADA_SPAN } from "./angles";

/**
 * Signs, nakshatras, lords and dignities — the fixed tables of Vedic astrology.
 * Signs are 0 = Aries (Mesha) … 11 = Pisces (Meena); nakshatras 0 = Ashwini … 26 = Revati.
 */

/** Sign (0–11) of a sidereal longitude. */
export const rashiOf = (longitude: number): number => Math.floor(norm360(longitude) / 30);

/** Degrees into the sign, 0–30. */
export const degreeInRashi = (longitude: number): number => norm360(longitude) % 30;

/** Nakshatra, pada and progress of a sidereal longitude. */
export const nakshatraOf = (longitude: number): NakshatraPosition => {
  const value = norm360(longitude);
  const index = Math.floor(value / NAKSHATRA_SPAN);
  const into = value - index * NAKSHATRA_SPAN;
  return { index, pada: Math.floor(into / PADA_SPAN) + 1, progress: into / NAKSHATRA_SPAN };
};

/**
 * Navamsa (D9) sign. Each sign holds nine 3°20′ navamsas, counted on from Aries
 * for fire signs, Capricorn for earth, Libra for air and Cancer for water —
 * which is the same as counting navamsas from 0° Aries round the zodiac.
 */
export const navamsaOf = (longitude: number): number => Math.floor(norm360(longitude) / PADA_SPAN) % 12;

/** Whole-sign house (1–12) of a sign, counted from a reference sign (the lagna, Moon…). */
export const houseFrom = (fromRashi: number, rashi: number): number => ((rashi - fromRashi + 12) % 12) + 1;

/** Lord of each sign, Aries … Pisces. */
export const SIGN_LORDS: readonly VisibleGrahaId[] = [
  "mars",
  "venus",
  "mercury",
  "moon",
  "sun",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "saturn",
  "jupiter",
];

/** Lord of a sign (0 = Aries). */
export const signLord = (rashi: number): VisibleGrahaId => at(SIGN_LORDS, rashi);

/** Vimshottari order: nakshatra n is ruled by DASHA_ORDER[n % 9]. */
export const DASHA_ORDER: readonly GrahaId[] = [
  "ketu",
  "venus",
  "sun",
  "moon",
  "mars",
  "rahu",
  "jupiter",
  "saturn",
  "mercury",
];

/** Vimshottari years of each lord (120 in all). */
export const DASHA_YEARS: Readonly<Record<GrahaId, number>> = {
  ketu: 7,
  venus: 20,
  sun: 6,
  moon: 10,
  mars: 7,
  rahu: 18,
  jupiter: 16,
  saturn: 19,
  mercury: 17,
};

/** Ruling graha of a nakshatra. */
export const nakshatraLord = (nakshatra: number): GrahaId => at(DASHA_ORDER, nakshatra % 9);

/** Exaltation sign of each graha (debilitation is the opposite sign). Rahu/Ketu follow the common Taurus/Scorpio view. */
const EXALTATION: Readonly<Record<GrahaId, number>> = {
  sun: 0,
  moon: 1,
  mars: 9,
  mercury: 5,
  jupiter: 3,
  venus: 11,
  saturn: 6,
  rahu: 1,
  ketu: 7,
};

/** Dignity of a graha in a sign: exalted, debilitated, own sign, or none. */
export const dignityOf = (id: GrahaId, rashi: number): Dignity => {
  if (EXALTATION[id] === rashi) return "exalted";
  if ((EXALTATION[id] + 6) % 12 === rashi) return "debilitated";
  if (id !== "rahu" && id !== "ketu" && signLord(rashi) === id) return "own";
  return "none";
};

/** Natural friendships (naisargika maitri) of the seven visible grahas. */
export type Relation = "friend" | "neutral" | "enemy";

const FRIENDS: Readonly<Record<VisibleGrahaId, readonly VisibleGrahaId[]>> = {
  sun: ["moon", "mars", "jupiter"],
  moon: ["sun", "mercury"],
  mars: ["sun", "moon", "jupiter"],
  mercury: ["sun", "venus"],
  jupiter: ["sun", "moon", "mars"],
  venus: ["mercury", "saturn"],
  saturn: ["mercury", "venus"],
};

const ENEMIES: Readonly<Record<VisibleGrahaId, readonly VisibleGrahaId[]>> = {
  sun: ["venus", "saturn"],
  moon: [],
  mars: ["mercury"],
  mercury: ["moon"],
  jupiter: ["mercury", "venus"],
  venus: ["sun", "moon"],
  saturn: ["sun", "moon", "mars"],
};

/** How `of` regards `toward` (not always mutual: the Moon has no enemies, but Mercury dislikes the Moon). */
export const relation = (of: VisibleGrahaId, toward: VisibleGrahaId): Relation =>
  FRIENDS[of].includes(toward) ? "friend" : ENEMIES[of].includes(toward) ? "enemy" : "neutral";

/** Lord of each weekday, Sunday … Saturday. */
export const WEEKDAY_LORDS: readonly VisibleGrahaId[] = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
];

/** Lord of a weekday (0 = Sunday). */
export const weekdayLord = (weekday: number): VisibleGrahaId => at(WEEKDAY_LORDS, weekday);

/** One graha's entry in a list of positions (every chart has all nine). */
export const grahaOf = <T extends { id: GrahaId }>(planets: readonly T[], id: GrahaId): T => {
  const planet = planets.find((entry) => entry.id === id);
  if (!planet) throw new Error(`No position for ${id}`);
  return planet;
};

/** Within this many degrees of the Sun a graha is combust (Mercury and Venus have tighter orbs when retrograde). */
export const combustOrb = (id: GrahaId, retrograde: boolean): number | null => {
  switch (id) {
    case "moon":
      return 12;
    case "mars":
      return 17;
    case "mercury":
      return retrograde ? 12 : 14;
    case "jupiter":
      return 11;
    case "venus":
      return retrograde ? 8 : 10;
    case "saturn":
      return 15;
    default:
      return null;
  }
};
