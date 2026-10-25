import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/** Content of the closing "Ask the stars" band. */
export const finalCtaSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  primaryCta: ctaSchema,
  /** Label of the WhatsApp button (the number comes from `site.config.ts`). */
  whatsappLabel: z.string().min(1),
});

export type FinalCtaContent = z.infer<typeof finalCtaSchema>;

/** Visual variants; the first is the default. */
export const finalCtaVariants = ["default"] as const;
