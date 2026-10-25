import { z } from "zod";
import { toolCtaSchema } from "@/lib/content/schema-primitives";

/** Content of the Panchang tool. */
export const panchangToolSchema = z.object({
  /** Heading over the results; "{date}" and "{place}" are filled in. */
  title: z.string().min(1),
  /** How it's calculated, under the results. */
  note: z.string().min(1),
  cta: toolCtaSchema,
});

export type PanchangToolContent = z.infer<typeof panchangToolSchema>;

export const panchangToolVariants = ["default"] as const;
