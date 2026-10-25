import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/** Content of the "Today in the Sky" strip (values come from the panchang). */
export const skyTodaySchema = z.object({
  title: z.string().min(1),
  /** "for {place}". */
  placeLine: z.string().min(1),
  /** Link to the full Panchang. */
  cta: ctaSchema,
});

export type SkyTodayContent = z.infer<typeof skyTodaySchema>;

export const skyTodayVariants = ["default"] as const;
