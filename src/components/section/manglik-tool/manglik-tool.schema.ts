import { z } from "zod";
import { toolCtaSchema, toolFormSchema } from "@/lib/content/schema-primitives";

/** Content of the Manglik check tool. */
export const manglikToolSchema = z.object({
  form: toolFormSchema,
  /** "{name}" is the person's name. */
  resultsTitle: z.string().min(1),
  resultsTitleNoName: z.string().min(1),
  /** Link text to the full Kundli with the same details. */
  kundliLink: z.string().min(1),
  cta: toolCtaSchema,
});

export type ManglikToolContent = z.infer<typeof manglikToolSchema>;

export const manglikToolVariants = ["default"] as const;
