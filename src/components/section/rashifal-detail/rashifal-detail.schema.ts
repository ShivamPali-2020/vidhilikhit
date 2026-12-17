import { z } from "zod";
import { toolCtaSchema } from "@/lib/content/schema-primitives";

const perPeriod = z.object({
  today: z.string().min(1),
  tomorrow: z.string().min(1),
  weekly: z.string().min(1),
  monthly: z.string().min(1),
});

/**
 * Words around one rashi's reading (`horoscope-rashi.json` → `sections.reading`).
 * `{rashi}` is the rashi's name in the page's language, `{latin}` the same in
 * Latin letters ("Tula"), `{western}` the Western sign ("Libra") and `{date}`
 * the reading's dates ("17 December 2026", "14–20 December 2026", "December
 * 2026"; docs/seo/SKILL.md → Rashifal titles).
 */
export const rashifalDetailSchema = z.object({
  /** Page `<h1>` per period. */
  titles: perPeriod,
  /** SEO titles and descriptions per period. */
  metaTitles: perPeriod,
  metaDescriptions: z.object({
    today: z.string().min(1).max(200),
    tomorrow: z.string().min(1).max(200),
    weekly: z.string().min(1).max(200),
    monthly: z.string().min(1).max(200),
  }),
  /** Under the `<h1>`: the other names ("Tula (Libra)"). */
  subtitle: z.string().min(1),
  /** The reading's first line opens with this, in bold (answer-first: "Tula rashi today, 17 December 2026:"). */
  lead: perPeriod,
  /** Questions under the reading (also `FAQPage` structured data), answered from the reading itself. */
  faq: z.object({
    title: z.string().min(1),
    /** Lucky colour and number, per period; answered by `luckyAnswer` (`{color}`, `{number}`, `{date}`). */
    lucky: perPeriod,
    luckyAnswer: z.string().min(1),
    /** Love, career, health and money, per period; answered with each area's `areaAnswer` (`{score}`, `{text}`). */
    areas: perPeriod,
    areaAnswer: z.string().min(1),
    /** How the reading is written; answered by `basedOn`. */
    method: z.string().min(1),
    /** Whether it's the same for everyone; answered by `personalAnswer` with the personal card's `{title}` and `{text}`. */
    personal: z.string().min(1),
    personalAnswer: z.string().min(1),
  }),
  /** How the reading was made, under it. */
  basedOn: z.string().min(1),
  /** Card inviting a personal reading. */
  personal: toolCtaSchema,
});

export type RashifalDetailContent = z.infer<typeof rashifalDetailSchema>;
