import {
  AstroTime,
  Body,
  e_tilt,
  Ecliptic,
  EclipticGeoMoon,
  GeoMoonState,
  GeoVector,
  MakeTime,
  RotateVector,
  Rotation_EQJ_ECT,
  SiderealTime,
  SunPosition,
  Vector,
} from "astronomy-engine";
import type { GrahaId, NodeType } from "@/types";
import { DEG, norm180, norm360 } from "./angles";

/**
 * Sidereal (Lahiri) positions of the grahas and the lagna.
 *
 * Tropical positions come from astronomy-engine (apparent, true ecliptic of
 * date, accurate to about an arcminute). The sidereal zodiac is then the
 * tropical one shifted back by the ayanamsa. Checked against Swiss Ephemeris
 * in `positions.test.ts`.
 */

/** Julian date of J2000.0 (2000-01-01 12:00 TT); astronomy-engine counts days from it. */
const J2000 = 2451545;

/**
 * Lahiri (Chitrapaksha) ayanamsa, defined as 23°15′ 00.658″ − 16.769″ on
 * 1956-09-22 0h UT (Indian Astronomical Ephemeris; the value Swiss Ephemeris
 * uses) and carried forward by the IAU 2006 general precession in longitude.
 */
const LAHIRI_EPOCH_JD = 2435553.5;
const LAHIRI_AT_EPOCH = 23.250182778 - 0.004658035;

/** IAU 2006 general precession in longitude (arcseconds) T Julian centuries after J2000. */
const precessionArcsec = (t: number): number =>
  5028.796195 * t + 1.1054348 * t ** 2 + 0.00007964 * t ** 3 - 0.000023857 * t ** 4 - 0.0000000383 * t ** 5;

const LAHIRI_EPOCH_PRECESSION = precessionArcsec((LAHIRI_EPOCH_JD - J2000) / 36525);

/** Accepts a Date or an AstroTime. */
export type When = Date | AstroTime;

const toTime = (when: When): AstroTime => MakeTime(when);

/** Mean Lahiri ayanamsa (measured from the mean equinox of date), in degrees. */
export const meanAyanamsa = (when: When): number => {
  const t = toTime(when).tt / 36525;
  return LAHIRI_AT_EPOCH + (precessionArcsec(t) - LAHIRI_EPOCH_PRECESSION) / 3600;
};

/**
 * Ayanamsa to subtract from apparent positions (true equinox of date): the mean
 * ayanamsa plus nutation in longitude. This is the value charts display.
 */
export const ayanamsa = (when: When): number => {
  const time = toTime(when);
  return meanAyanamsa(time) + e_tilt(time).dpsi / 3600;
};

/** Apparent tropical ecliptic longitude of a visible graha (true equinox of date). */
const tropicalLongitude = (id: Exclude<GrahaId, "rahu" | "ketu">, time: AstroTime): number => {
  switch (id) {
    case "sun":
      return SunPosition(time).elon;
    case "moon":
      return EclipticGeoMoon(time).lon;
    default:
      return Ecliptic(GeoVector(BODIES[id], time, true)).elon;
  }
};

const BODIES = {
  mars: Body.Mars,
  mercury: Body.Mercury,
  jupiter: Body.Jupiter,
  venus: Body.Venus,
  saturn: Body.Saturn,
} as const;

/** Mean lunar ascending node (Meeus, Astronomical Algorithms 47.7), mean equinox of date. */
const meanNodeTropical = (time: AstroTime): number => {
  const t = time.tt / 36525;
  return norm360(125.0445479 - 1934.1362891 * t + 0.0020754 * t ** 2 + t ** 3 / 467441 - t ** 4 / 60616000);
};

/**
 * True (osculating) lunar node: where the plane of the Moon's instantaneous
 * orbit crosses the ecliptic of date, from the Moon's position and velocity.
 */
const trueNodeTropical = (time: AstroTime): number => {
  const state = GeoMoonState(time);
  const rotation = Rotation_EQJ_ECT(time);
  const r = RotateVector(rotation, new Vector(state.x, state.y, state.z, time));
  const v = RotateVector(rotation, new Vector(state.vx, state.vy, state.vz, time));
  // Angular momentum h = r × v; the ascending node lies along ẑ × h.
  const hx = r.y * v.z - r.z * v.y;
  const hy = r.z * v.x - r.x * v.z;
  return norm360(Math.atan2(hx, -hy) / DEG);
};

/** Sidereal longitude of one graha at a moment. */
export const siderealLongitude = (id: GrahaId, when: When, nodeType: NodeType = "mean"): number => {
  const time = toTime(when);
  if (id === "rahu" || id === "ketu") {
    const rahu =
      nodeType === "mean" ? meanNodeTropical(time) - meanAyanamsa(time) : trueNodeTropical(time) - ayanamsa(time);
    return norm360(id === "rahu" ? rahu : rahu + 180);
  }
  return norm360(tropicalLongitude(id, time) - ayanamsa(time));
};

/** Sidereal longitude and daily motion of a graha. */
export type GrahaMotion = { longitude: number; speed: number };

/** Half-width (days) of the window used to measure daily motion. */
const SPEED_STEP = 0.25;

/** Sidereal longitude plus speed (°/day, negative = retrograde) of a graha. */
export const grahaMotion = (id: GrahaId, when: When, nodeType: NodeType = "mean"): GrahaMotion => {
  const time = toTime(when);
  const before = siderealLongitude(id, time.AddDays(-SPEED_STEP), nodeType);
  const after = siderealLongitude(id, time.AddDays(SPEED_STEP), nodeType);
  return {
    longitude: siderealLongitude(id, time, nodeType),
    speed: norm180(after - before) / (2 * SPEED_STEP),
  };
};

/** Every graha in traditional order. */
export const GRAHAS: readonly GrahaId[] = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
];

/**
 * Sidereal ascendant (lagna) for a moment and place.
 * The ecliptic degree rising in the east, from local apparent sidereal time
 * θ and the true obliquity ε: λ = atan2(cos θ, −(sin θ cos ε + tan φ sin ε)).
 */
export const siderealAscendant = (when: When, latitude: number, longitude: number): number => {
  const time = toTime(when);
  const theta = norm360(SiderealTime(time) * 15 + longitude) * DEG;
  const obliquity = e_tilt(time).tobl * DEG;
  const phi = latitude * DEG;
  const tropical =
    Math.atan2(Math.cos(theta), -(Math.sin(theta) * Math.cos(obliquity) + Math.tan(phi) * Math.sin(obliquity))) / DEG;
  return norm360(tropical - ayanamsa(time));
};
