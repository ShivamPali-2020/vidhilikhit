import { z } from "zod";
import { toolCtaSchema, toolFormSchema } from "@/lib/content/schema-primitives";

/** Content of the Janam Kundli tool (labels shared by all tools live in `ui.json` → `tools`). */
export const kundliToolSchema = z.object({
  form: toolFormSchema,
  /** Results heading; "{name}" is the person's name. */
  resultsTitle: z.string().min(1),
  /** Heading when no name was given. */
  resultsTitleNoName: z.string().min(1),
  /** Link text to the full Manglik check. */
  manglikLink: z.string().min(1),
  cta: toolCtaSchema,
});

export type KundliToolContent = z.infer<typeof kundliToolSchema>;

export const kundliToolVariants = ["default"] as const;
