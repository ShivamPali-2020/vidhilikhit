/**
 * Types for the Rashifal (horoscope) generator and pages.
 */
import type { AstroNames, RashifalTemplates } from "@/lib/content/astro-schemas";
import type { GrahaId } from "./astro";

/** The four horoscope periods, also the URL segment (`/horoscope/today/mesh/`). */
export type RashifalPeriod = "today" | "tomorrow" | "weekly" | "monthly";

/** The four meters on every reading. */
export type LifeArea = "love" | "career" | "health" | "money";

/** Lucky colour keys (swatches in `horoscope.config.ts`, names in `ui.json` → `horoscope.colors`). */
export type LuckyColor =
  | "saffron"
  | "gold"
  | "white"
  | "silver"
  | "red"
  | "coral"
  | "green"
  | "emerald"
  | "yellow"
  | "pink"
  | "cream"
  | "blue"
  | "navy";

/** A graha changing sign or direction during a period. */
export type SkyEvent = {
  kind: "ingress" | "retrograde" | "direct";
  graha: GrahaId;
  /** Local date ("YYYY-MM-DD") it happens. */
  date: string;
  /** Sign entered (ingress) or occupied (stations). */
  rashi: number;
};

/**
 * Sky facts for one period, shared by all twelve rashis: the Moon's sign each
 * day, the day's nakshatra, slow planets' signs and any events.
 */
export type RashifalSky = {
  period: RashifalPeriod;
  /** "2026-10-25" (day), "2026-10-19" (week's Monday) or "2026-10" (month). */
  key: string;
  /** First and last local date covered, inclusive. */
  start: string;
  end: string;
  /** Moon's sign at local noon of each day. */
  moonByDay: { date: string; rashi: number }[];
  /** Moon's nakshatra at noon on the first day. */
  nakshatra: number;
  /** Each graha's sign at noon on the first day. */
  signs: Record<GrahaId, number>;
  /** Sun's sign at the end of the period (it changes sign mid-month). */
  sunEndSign: number;
  events: SkyEvent[];
};

/** One life area of a reading: meter (1–5) and its line. */
export type AreaReading = { score: number; text: string };

/** A finished reading for one rashi and period. */
export type RashifalReading = {
  rashi: number;
  period: RashifalPeriod;
  key: string;
  start: string;
  end: string;
  paragraphs: string[];
  areas: Record<LifeArea, AreaReading>;
  luckyColor: LuckyColor;
  luckyNumber: number;
};

/** A reading cut down for cards (hub grid, home wheel): the opening paragraph only. */
export type RashifalSummary = Omit<RashifalReading, "paragraphs" | "areas"> & {
  lead: string;
  scores: Record<LifeArea, number>;
};

export type { AstroNames, RashifalTemplates };
