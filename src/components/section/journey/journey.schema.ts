import { z } from "zod";

/** Content of the "how it works" journey: 3–6 steps joined by a constellation line. */
export const journeySchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  steps: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })).min(3).max(6),
});

export type JourneyContent = z.infer<typeof journeySchema>;

/** Visual variants; the first is the default. */
export const journeyVariants = ["default"] as const;
