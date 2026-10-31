import type { GrahaId, LuckyColor, RashifalPeriod } from "@/types";

/**
 * Rashifal pages and the facts the generator uses that aren't words
 * (docs/astro-engine/SKILL.md → Rashifal). Words live in
 * `src/content/<lang>/rashifal.json`.
 */

/** URL slug of each rashi, Aries (Mesh) first. Pages: `/horoscope/<period>/<slug>/`. */
export const rashiSlugs = [
  "mesh",
  "vrishabh",
  "mithun",
  "kark",
  "simha",
  "kanya",
  "tula",
  "vrishchik",
  "dhanu",
  "makar",
  "kumbh",
  "meen",
] as const;

export type RashiSlug = (typeof rashiSlugs)[number];

/** Periods in tab order. */
export const rashifalPeriods: readonly RashifalPeriod[] = ["today", "tomorrow", "weekly", "monthly"];

/** Swatch for each lucky colour (the name comes from `ui.json`). */
export const luckyColorSwatches: Record<LuckyColor, string> = {
  saffron: "#F4A300",
  gold: "#D4A017",
  white: "#FFFFFF",
  silver: "#C0C4CC",
  red: "#D7263D",
  coral: "#F08060",
  green: "#2E9E5B",
  emerald: "#127A5A",
  yellow: "#F5D547",
  pink: "#F2A7C3",
  cream: "#F3E7C9",
  blue: "#3B6FD8",
  navy: "#1F2A5A",
};

/** Colours traditionally linked to each graha (lucky colours are drawn from these). */
export const grahaColors: Record<GrahaId, readonly LuckyColor[]> = {
  sun: ["saffron", "gold"],
  moon: ["white", "silver"],
  mars: ["red", "coral"],
  mercury: ["green", "emerald"],
  jupiter: ["yellow", "gold"],
  venus: ["pink", "cream"],
  saturn: ["blue", "navy"],
  rahu: ["navy", "blue"],
  ketu: ["silver", "cream"],
};

/** Number of each graha in Vedic numerology. */
export const grahaNumbers: Record<GrahaId, number> = {
  sun: 1,
  moon: 2,
  jupiter: 3,
  rahu: 4,
  mercury: 5,
  venus: 6,
  ketu: 7,
  saturn: 8,
  mars: 9,
};
