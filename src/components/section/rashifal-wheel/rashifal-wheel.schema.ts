import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/** Content of the home page's Rashifal wheel. */
export const rashifalWheelSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Link to the Rashifal hub. */
  cta: ctaSchema,
});

export type RashifalWheelContent = z.infer<typeof rashifalWheelSchema>;

export const rashifalWheelVariants = ["default"] as const;
