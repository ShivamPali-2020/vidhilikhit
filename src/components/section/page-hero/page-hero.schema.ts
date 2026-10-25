import { z } from "zod";
import { ctaSchema, hrefSchema } from "@/lib/content/schema-primitives";

/**
 * Content of an inner page's opening section (smaller than the home hero).
 * `breadcrumbs` is not written in content files: the page adds it from its
 * own title (see `createSectionPage`).
 */
export const pageHeroSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  /** The page's `<h1>`. */
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  cta: ctaSchema.optional(),
  breadcrumbs: z
    .object({
      label: z.string().min(1),
      items: z.array(z.object({ label: z.string().min(1), href: hrefSchema.optional() })).min(1),
    })
    .optional(),
});

export type PageHeroContent = z.infer<typeof pageHeroSchema>;

/** `mandala`: faint turning mandala on the right; `plain`: text only (policies). */
export const pageHeroVariants = ["mandala", "plain"] as const;
