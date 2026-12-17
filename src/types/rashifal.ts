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

/** The slow grahas a year's Rashifal follows (Ketu is always opposite Rahu). */
export type YearGraha = "jupiter" | "saturn" | "rahu";

/** One stay of a slow graha in a sign during the year, clipped to the year (local dates, inclusive). */
export type YearStay = { graha: YearGraha; rashi: number; start: string; end: string };

/** Each month's signs at its 15th, noon (for the months' and areas' scores). */
export type YearMonthSky = { month: string; sun: number; jupiter: number; saturn: number; venus: number; mars: number };

/** Sky facts for a year, shared by all twelve rashis. */
export type RashifalYearSky = {
  year: number;
  stays: YearStay[];
  /** Jupiter's and Saturn's stations (turning retrograde or direct) in the year. */
  stations: SkyEvent[];
  months: YearMonthSky[];
};

/** Saturn's hard stretches from a Moon sign: Sade Sati's three phases, Kantaka (4th) and Ashtama (8th) Shani. */
export type SaturnPhase = "rising" | "peak" | "setting" | "kantaka" | "ashtama";

/** One stay as seen from a rashi: its house and the passage for it. */
export type YearStayReading = YearStay & { house: number; text: string };

/** A rashi's year: the overview's tone, each slow graha's stays, Saturn's phases, the four areas and the months. */
export type RashifalYearReading = {
  rashi: number;
  year: number;
  tone: "good" | "mixed" | "hard";
  stays: YearStayReading[];
  /** Jupiter's and Saturn's stations, as sentences. */
  stations: string[];
  saturnPhases: { phase: SaturnPhase; start: string; end: string }[];
  areas: Record<LifeArea, AreaReading>;
  /** `YYYY-MM`, in calendar order. */
  bestMonths: string[];
  carefulMonths: string[];
  luckyColor: LuckyColor;
  luckyNumber: number;
};
