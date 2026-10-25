import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the hero section. This schema validates the content files and,
 * in Phase 5, generates the hero's edit form in Siddhesh's dashboard.
 */
export const heroSchema = z.object({
  /** Small line above the title. */
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  primaryCta: ctaSchema,
  secondaryCta: ctaSchema.optional(),
  /** Up to four short trust facts shown under the buttons. Real facts only. */
  highlights: z.array(z.string().min(1)).max(4).default([]),
  /** The Quick Kundli card beside the headline (shown while the Kundli tool is on). */
  quickKundli: z
    .object({
      title: z.string().min(1),
      text: z.string().min(1).optional(),
      submit: z.string().min(1),
      /** Privacy line under the button. */
      note: z.string().min(1),
    })
    .optional(),
});

export type HeroContent = z.infer<typeof heroSchema>;

/** Visual variants of the hero; the first is the default. */
export const heroVariants = ["default"] as const;
