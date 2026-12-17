import { z } from "zod";

/** Shape every page file must have; section content is validated by each section's schema. */
export const pageContentSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    fullTitle: z.string().min(1).optional(),
    description: z.string().min(1).max(200),
    /** Added after a page's own description when it still fits in 160 characters (consultation pages: `{duration}`). */
    descriptionMore: z.string().min(1).optional(),
    breadcrumb: z.string().min(1).optional(),
  }),
  sections: z.record(z.string(), z.unknown()),
});
