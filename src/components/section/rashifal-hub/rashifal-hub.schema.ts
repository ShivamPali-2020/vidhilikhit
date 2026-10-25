import { z } from "zod";

/** Content of the Rashifal hub grid (the page's `<h1>` lives in its page hero). */
export const rashifalHubSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** How the readings are made, under the grid. */
  note: z.string().min(1),
});

export type RashifalHubContent = z.infer<typeof rashifalHubSchema>;

export const rashifalHubVariants = ["default"] as const;
