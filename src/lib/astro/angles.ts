/**
 * Angle helpers shared by the astrology engine.
 */

export const DEG = Math.PI / 180;

/** Length of one nakshatra: 360° / 27 = 13°20′. */
export const NAKSHATRA_SPAN = 360 / 27;

/** Length of one pada (quarter nakshatra) = one navamsa: 3°20′. */
export const PADA_SPAN = NAKSHATRA_SPAN / 4;

/** Milliseconds in a day. */
export const DAY_MS = 86_400_000;

/** Any angle → [0, 360). */
export const norm360 = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** Any angle → (-180, 180], the shortest signed difference. */
export const norm180 = (degrees: number): number => {
  const value = norm360(degrees);
  return value > 180 ? value - 360 : value;
};

/** Degrees → { degrees, minutes, seconds } (truncated, never "60′"). */
export const toDms = (value: number): { d: number; m: number; s: number } => {
  const totalSeconds = Math.floor(Math.abs(value) * 3600 + 1e-6);
  return { d: Math.floor(totalSeconds / 3600), m: Math.floor((totalSeconds % 3600) / 60), s: totalSeconds % 60 };
};

/** `12.5` → `"12°30′"` (degree within a sign, for tables and charts). */
export const formatDegree = (value: number): string => {
  const { d, m } = toDms(value);
  return `${d}°${String(m).padStart(2, "0")}′`;
};
