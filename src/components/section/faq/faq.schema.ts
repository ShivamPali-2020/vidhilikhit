import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/** Content of an FAQ section. Questions also become FAQPage structured data. */
export const faqSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  items: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).min(1),
  /** e.g. "Still have a question? Ask on WhatsApp". */
  cta: ctaSchema.optional(),
});

export type FaqContent = z.infer<typeof faqSchema>;

/** Visual variants; the first is the default. */
export const faqVariants = ["default"] as const;
