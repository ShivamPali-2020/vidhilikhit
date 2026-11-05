import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the consultations section. The consultations themselves come
 * from the services catalog (`services.config.ts` + `services.json`).
 */
export const consultationsSchema = z.object({
  /**
   * The page's opening (a page without a page hero, like `/services/`): the
   * title is the page's `<h1>`, right under the header, and the chips and
   * cards follow closely, so a phone shows them on the first screen.
   */
  pageTitle: z.boolean().default(false),
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Show the life-area filter chips. */
  showFilters: z.boolean().default(true),
  /** Cards shown under "All" (the rest are one tap away via a filter or `cta`). Omit to show all. */
  limit: z.number().int().min(1).optional(),
  /** Button under the cards (e.g. "See all consultations"). */
  cta: ctaSchema.optional(),
});

export type ConsultationsContent = z.infer<typeof consultationsSchema>;

/** `carousel`: swipeable row on phones, grid above (home). `grid`: grid everywhere (services page). */
export const consultationsVariants = ["carousel", "grid"] as const;
