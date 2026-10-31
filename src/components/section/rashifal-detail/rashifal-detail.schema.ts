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
 * `{rashi}` and `{western}` are filled with the rashi's names.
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
  /** How the reading was made, under it. */
  basedOn: z.string().min(1),
  /** Card inviting a personal reading. */
  personal: toolCtaSchema,
});

export type RashifalDetailContent = z.infer<typeof rashifalDetailSchema>;
