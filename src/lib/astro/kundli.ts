import { MakeTime } from "astronomy-engine";
import { astroConfig } from "@/config/astro.config";
import type { BirthDetails, Kundli, NodeType, PlanetPosition } from "@/types";
import { norm180 } from "./angles";
import { vimshottari } from "./dasha";
import { manglikCheck } from "./manglik";
import { birthStarAttributes } from "./milan";
import { panchangLimbs } from "./panchang";
import { ayanamsa, GRAHAS, grahaMotion, siderealAscendant } from "./positions";
import { utcOffsetSeconds, zonedTimeToUtc } from "./time";
import { combustOrb, degreeInRashi, dignityOf, grahaOf, houseFrom, nakshatraOf, navamsaOf, rashiOf } from "./zodiac";

/** Options that change how a chart is calculated (defaults from `astro.config.ts`). */
export type KundliOptions = { nodeType?: NodeType; dashaYearDays?: number };

/** Moon closer than this (degrees) to a nakshatra edge triggers the birth-time note. */
const BOUNDARY_WARNING = 1;

/**
 * A complete birth chart from the details a visitor enters: graha positions,
 * lagna, whole-sign houses, Navamsa, Vimshottari dasha, Manglik check, birth
 * star attributes and the panchang at birth. Pure and synchronous; runs in
 * the browser in a few milliseconds.
 */
export const calculateKundli = (birth: BirthDetails, options: KundliOptions = {}): Kundli => {
  const nodeType = options.nodeType ?? astroConfig.nodeType;
  const instant = zonedTimeToUtc(birth.date, birth.time, birth.place.timeZone);
  const time = MakeTime(instant);

  const lagnaLongitude = siderealAscendant(time, birth.place.latitude, birth.place.longitude);
  const lagnaRashi = rashiOf(lagnaLongitude);
  const motions = GRAHAS.map((id) => ({ id, ...grahaMotion(id, time, nodeType) }));
  const sun = grahaOf(motions, "sun");

  const planets: PlanetPosition[] = motions.map(({ id, longitude, speed }) => {
    const rashi = rashiOf(longitude);
    // The nodes always move backwards, but the mean node's speed is shown as retrograde by convention.
    const retrograde = id === "rahu" || id === "ketu" ? true : speed < 0;
    const orb = combustOrb(id, retrograde);
    return {
      id,
      longitude,
      speed,
      retrograde,
      combust: orb !== null && Math.abs(norm180(longitude - sun.longitude)) < orb,
      rashi,
      degree: degreeInRashi(longitude),
      nakshatra: nakshatraOf(longitude),
      house: houseFrom(lagnaRashi, rashi),
      navamsa: navamsaOf(longitude),
      dignity: dignityOf(id, rashi),
    };
  });

  const moon = grahaOf(planets, "moon");
  const intoNakshatra = moon.nakshatra.progress * (360 / 27);

  return {
    birth,
    utc: instant.toISOString(),
    utcOffsetMinutes: Math.round(utcOffsetSeconds(instant, birth.place.timeZone) / 60),
    ayanamsa: ayanamsa(time),
    nodeType,
    lagna: {
      longitude: lagnaLongitude,
      rashi: lagnaRashi,
      degree: degreeInRashi(lagnaLongitude),
      nakshatra: nakshatraOf(lagnaLongitude),
      navamsa: navamsaOf(lagnaLongitude),
    },
    planets,
    moonNearBoundary: intoNakshatra < BOUNDARY_WARNING || 360 / 27 - intoNakshatra < BOUNDARY_WARNING,
    dasha: vimshottari(moon.longitude, instant, options.dashaYearDays ?? astroConfig.dashaYearDays),
    manglik: manglikCheck(lagnaRashi, planets),
    attributes: birthStarAttributes(moon.longitude),
    limbs: panchangLimbs(instant, birth.place.timeZone),
  };
};
