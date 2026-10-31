import { z } from "zod";

/**
 * Schemas for the astrology vocabulary (`src/content/<lang>/astro.json`) and
 * the Rashifal text library (`src/content/<lang>/rashifal.json`).
 */

/** A list that must have exactly `length` non-empty strings. */
const names = (length: number) => z.array(z.string().min(1)).length(length);

/** Two or more wordings of the same idea; the generator picks one per day so text doesn't repeat. */
const variants = z.array(z.string().min(1)).min(2);

const graha = z.object({ name: z.string().min(1), short: z.string().min(1) });

/** Names of everything the tools display, in one language. */
export const astroNamesSchema = z.object({
  grahas: z.object({
    sun: graha,
    moon: graha,
    mars: graha,
    mercury: graha,
    jupiter: graha,
    venus: graha,
    saturn: graha,
    rahu: graha,
    ketu: graha,
  }),
  /** Aries … Pisces, as Indian names ("Mesh") with the western name for context. */
  rashis: z.array(z.object({ name: z.string().min(1), western: z.string().min(1) })).length(12),
  nakshatras: names(27),
  /** Tithis 1–15 of a paksha; the 15th of each paksha has its own name below. */
  tithis: names(14),
  purnima: z.string().min(1),
  amavasya: z.string().min(1),
  pakshas: z.object({ shukla: z.string().min(1), krishna: z.string().min(1) }),
  yogas: names(27),
  /** Bava, Balava, Kaulava, Taitila, Garaja, Vanija, Vishti, Shakuni, Chatushpada, Naga, Kimstughna. */
  karanas: names(11),
  /** Sunday first. */
  weekdays: names(7),
  /** Chaitra … Phalguna. */
  months: names(12),
  adhika: z.string().min(1),
  varnas: names(4),
  vashyas: names(5),
  yonis: names(14),
  ganas: names(3),
  nadis: names(3),
  kootas: z.object({
    varna: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    vashya: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    tara: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    yoni: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    maitri: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    gana: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    bhakoot: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
    nadi: z.object({ name: z.string().min(1), meaning: z.string().min(1) }),
  }),
  /** "1st" … "12th". */
  ordinals: names(12),
  /** What each house is about, short ("home and mother"). */
  houseThemes: names(12),
});

export type AstroNames = z.infer<typeof astroNamesSchema>;

/** Three wordings per score band for one life area. */
const areaLines = z.object({ high: variants, mid: variants, low: variants });

/**
 * The Rashifal text library. Each passage is chosen by real transits
 * (docs/astro-engine/SKILL.md → Rashifal); `{placeholders}` are filled in.
 */
export const rashifalTemplatesSchema = z.object({
  areas: z.object({ love: areaLines, career: areaLines, health: areaLines, money: areaLines }),
  daily: z.object({
    /** Moon in the 1st … 12th house from the rashi; each with variants. */
    moon: z.array(variants).length(12),
    /** "{nakshatra}" and "{note}". */
    nakshatraIntro: z.string().min(1),
    /** One line about each nakshatra's mood. */
    nakshatraNotes: names(27),
    /** A small practice for each weekday, Sunday first. */
    dayTips: names(7),
  }),
  weekly: z.object({
    /** The house the Moon starts the week in. */
    opening: names(12),
    /** "{days}". */
    bestDays: z.string().min(1),
    carefulDays: z.string().min(1),
    quiet: z.string().min(1),
  }),
  monthly: z.object({
    sun: names(12),
    /** "{day}", "{ordinal}", "{theme}". */
    sunShift: z.string().min(1),
    jupiter: names(12),
    saturn: names(12),
    rahu: names(12),
  }),
  events: z.object({
    /** "{graha}", "{sign}", "{day}", "{ordinal}", "{theme}". */
    ingress: z.string().min(1),
    /** "{graha}", "{day}", "{ordinal}", "{theme}". */
    retrograde: z.string().min(1),
    direct: z.string().min(1),
  }),
});

export type RashifalTemplates = z.infer<typeof rashifalTemplatesSchema>;
