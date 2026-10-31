import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the reviews section. The reviews are the ones approved in the
 * dashboard (until there are any, `src/content/reviews.json`).
 */
export const reviewsSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Short honesty line under the reviews ("Every story here comes from a real client…"). */
  promise: z.string().min(1).optional(),
  /** Link to the full reviews page. */
  cta: ctaSchema.optional(),
  /** Invitation to past clients to share their experience (opens the review page, `/review/`). */
  share: z.object({
    title: z.string().min(1),
    text: z.string().min(1),
    label: z.string().min(1),
  }),
});

export type ReviewsContent = z.infer<typeof reviewsSchema>;

/**
 * `showcase` (home, About): the first six reviews and a link to the rest.
 * `wall` (reviews page): every review. Both use the same calm card grid.
 */
export const reviewsVariants = ["showcase", "wall"] as const;
