import type { PageConfig } from "@/types";

/** Rashifal hub (`/horoscope/`). Content: `src/content/<lang>/horoscope.json`. */
export const horoscopePageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "rashis", type: "rashifal-hub", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;

/**
 * One rashi's reading (`/horoscope/<period>/<rashi>/`): the reading itself is
 * rendered by the page; these sections follow it. Content: `horoscope-rashi.json`.
 */
export const horoscopeRashiPageConfig = {
  sections: [{ id: "ask", type: "final-cta", enabled: true }],
} as const satisfies PageConfig;

/**
 * One rashi's year (`/horoscope/<year>/<rashi>/`, the year in
 * `rashifalYears` in `src/lib/astro/rashifal-years.ts`): the year is rendered by the page;
 * these sections follow it. Content: `horoscope-year.json`.
 */
export const horoscopeYearPageConfig = {
  sections: [{ id: "ask", type: "final-cta", enabled: true }],
} as const satisfies PageConfig;
