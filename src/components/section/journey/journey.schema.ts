import { z } from "zod";

/** Pictures a step can show (mapped to icons in `JourneySteps.tsx`). */
export const journeyIcons = ["choose", "details", "payment", "calendar", "meet", "remedies"] as const;

/** Content of the "how it works" journey: 3–6 steps, shown as simple cards in a row. */
export const journeySchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  steps: z
    .array(
      z.object({
        /** Icon in the step's tile; without one the tile shows the step number. */
        icon: z.enum(journeyIcons).optional(),
        title: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3)
    .max(6),
});

export type JourneyContent = z.infer<typeof journeySchema>;

/** Visual variants; the first is the default. */
export const journeyVariants = ["default"] as const;
