import { z } from "zod";
import { toolCtaSchema, toolFormSchema } from "@/lib/content/schema-primitives";

/** Content of the Kundli Milan (guna matching) tool. */
export const milanToolSchema = z.object({
  form: toolFormSchema,
  /** "{boy}" and "{girl}" are the two names. */
  resultsTitle: z.string().min(1),
  resultsTitleNoName: z.string().min(1),
  cta: toolCtaSchema,
});

export type MilanToolContent = z.infer<typeof milanToolSchema>;

export const milanToolVariants = ["default"] as const;
