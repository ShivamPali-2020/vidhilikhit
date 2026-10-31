import { astroConfig } from "@/config/astro.config";
import type { ManglikCancellation, ManglikResult, ManglikRule, PlanetPosition } from "@/types";
import { grahaOf, houseFrom } from "./zodiac";

/**
 * Signs in which Mars in a given house is traditionally harmless
 * (e.g. Mars in the 7th in Cancer or Capricorn). House → signs.
 */
const HOUSE_SIGN_EXCEPTIONS: Readonly<Record<number, readonly number[]>> = {
  1: [0, 7], // Aries, Scorpio — Mars's own signs
  2: [2, 5], // Gemini, Virgo
  4: [0, 7], // Aries, Scorpio
  7: [3, 9], // Cancer, Capricorn
  8: [8, 11], // Sagittarius, Pisces
  12: [1, 6], // Taurus, Libra
};

/**
 * Manglik check.
 *
 * Mars in one of the rule's houses (default 1, 4, 7, 8, 12) from the lagna is
 * Manglik ("strong"); when the rule also counts from the Moon or Venus, a
 * placement from those alone is "mild". Common cancellations remove the dosha:
 * Mars in its own or exaltation sign, a harmless sign for that house, or
 * Jupiter joining or aspecting Mars. Traditions differ (see `astro.config.ts`);
 * Siddhesh reviews any Manglik question personally.
 */
export const manglikCheck = (
  lagnaRashi: number,
  planets: readonly PlanetPosition[],
  rule: ManglikRule = astroConfig.manglik,
): ManglikResult => {
  const find = (id: PlanetPosition["id"]) => grahaOf(planets, id);
  const mars = find("mars");
  const jupiter = find("jupiter");
  const houses = {
    lagna: houseFrom(lagnaRashi, mars.rashi),
    moon: houseFrom(find("moon").rashi, mars.rashi),
    venus: houseFrom(find("venus").rashi, mars.rashi),
  };
  const from = rule.from.filter((point) => rule.houses.includes(houses[point]));

  const cancellations: ManglikCancellation[] = [];
  const first = from[0];
  if (first) {
    if (mars.dignity === "own" || mars.dignity === "exalted") cancellations.push("ownOrExalted");
    const manglikHouse = from.includes("lagna") ? houses.lagna : houses[first];
    if (HOUSE_SIGN_EXCEPTIONS[manglikHouse]?.includes(mars.rashi)) cancellations.push("houseSign");
    if (jupiter.rashi === mars.rashi) cancellations.push("jupiterWithMars");
    // Jupiter aspects the 5th, 7th and 9th signs from itself.
    else if ([5, 7, 9].includes(houseFrom(jupiter.rashi, mars.rashi))) cancellations.push("jupiterAspect");
  }

  const level: ManglikResult["level"] = !first
    ? "none"
    : cancellations.length > 0
      ? "cancelled"
      : from.includes("lagna")
        ? "strong"
        : "mild";

  return { rule: { houses: [...rule.houses], from: [...rule.from] }, houses, from, cancellations, level };
};
