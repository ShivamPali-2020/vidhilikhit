import type { AstroConfig } from "@/types";

/**
 * Settings for the astrology engine and the free tools (docs/astro-engine/SKILL.md).
 * Changing a calculation setting changes every chart on the site, so the
 * reference tests in `src/lib/astro/` must still pass afterwards.
 */
export const astroConfig = {
  /** Rahu/Ketu: the mean node is the traditional Indian default. */
  nodeType: "mean",
  /** Length of a Vimshottari dasha year in days (365.25, as most Indian software uses). */
  dashaYearDays: 365.25,
  /** Rashifal days, weeks and months follow Indian Standard Time. */
  timeZone: "Asia/Kolkata",
  /** Where "Today in the Sky" and the Panchang start (Siddhesh's home town). */
  defaultPlace: {
    name: "Pusad, Maharashtra, India",
    latitude: 19.9133,
    longitude: 77.5725,
    timeZone: "Asia/Kolkata",
  },
  /**
   * Manglik rule, from the classic shloka "लग्ने व्यये च पाताले जामित्रे चाष्टमे कुजे":
   * Mars in the 1st, 12th, 4th, 7th or 8th house from the lagna. The South Indian
   * list adds the 2nd; some astrologers also count from the Moon and Venus
   * (add "moon", "venus"; a placement from those alone shows as "mild").
   * The wording in `ui.json` → `tools.manglik` and `manglik.json` describes this
   * rule, so update it in all three languages when the rule changes.
   */
  manglik: {
    houses: [1, 4, 7, 8, 12],
    from: ["lagna"],
  },
  /**
   * Kundli Milan verdicts by guna total: 18 is the traditional minimum, 25 good,
   * 32 excellent. The result's score scale and `ui.json` → `tools.milan.scaleNote`
   * show these numbers, so update the note in all three languages with them.
   */
  milanVerdicts: { excellent: 32, good: 25, average: 18 },
} as const satisfies AstroConfig;
