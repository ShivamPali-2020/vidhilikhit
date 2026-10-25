import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the remedies section. The six remedies come from the remedies
 * catalog (`remedies.config.ts` + `remedies.json`).
 */
export const remediesSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Link to the full Remedies page (teaser) or to booking (full page). */
  cta: ctaSchema.optional(),
});

export type RemediesContent = z.infer<typeof remediesSchema>;

/** `teaser` (home): flip cards. `full` (Remedies page): one large panel per remedy. */
export const remediesVariants = ["teaser", "full"] as const;
