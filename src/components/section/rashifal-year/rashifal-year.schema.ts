import { z } from "zod";
import { toolCtaSchema } from "@/lib/content/schema-primitives";

const text = z.string().min(1);
const variants = z.array(text).min(1);

/**
 * Words around one rashi's year (`horoscope-year.json` → `sections.reading`;
 * docs/seo/SKILL.md → Rashifal 2027). `{rashi}` is the rashi's name in the
 * page's language, `{latin}` the same in Latin letters, `{western}` the
 * Western sign and `{year}` the year. The passages for each planet come from
 * the monthly text library (`rashifal.json`).
 */
export const rashifalYearSchema = z.object({
  /** Page `<h1>`, and the other names under it. */
  title: text,
  subtitle: text,
  metaTitle: text,
  metaDescription: z.string().min(1).max(200),
  /** The overview opens with this, in bold (answer-first). */
  lead: text,
  /** The overview, by the year's tone; one variant is picked per rashi. */
  overview: z.object({ good: variants, mixed: variants, hard: variants }),
  planets: z.object({
    title: text,
    jupiter: text,
    saturn: text,
    rahu: text,
    /** "{graha}", "{sign}". */
    stay: text,
    /** "{from}", "{to}". */
    dates: text,
    /** "{sign}". */
    ketu: text,
    stations: text,
  }),
  saturn: z.object({
    title: text,
    phases: z.object({ rising: text, peak: text, setting: text, kantaka: text, ashtama: text }),
    none: text,
  }),
  areasTitle: text,
  months: z.object({ title: text, best: text, careful: text }),
  luckyTitle: text,
  other: text,
  basedOn: text,
  personal: toolCtaSchema,
  faq: z.object({
    title: text,
    year: text,
    sadeSati: text,
    /** "{phase}", "{from}", "{to}". */
    phase: text,
    months: text,
    /** "{months}". */
    monthsBest: text,
    monthsCareful: text,
    jupiter: text,
    /** "{sign}", "{from}", "{to}"; joined into `jupiterAnswer`'s "{list}". */
    jupiterStay: text,
    jupiterAnswer: text,
  }),
});

export type RashifalYearContent = z.infer<typeof rashifalYearSchema>;
