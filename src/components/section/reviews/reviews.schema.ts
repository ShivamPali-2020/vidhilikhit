import { z } from "zod";
import { ctaSchema } from "@/lib/content/schema-primitives";

/**
 * Content of the reviews section. The reviews come from
 * `src/content/reviews.json` (approved in the dashboard from Phase 5).
 */
export const reviewsSchema = z.object({
  eyebrow: z.string().min(1).optional(),
  title: z.string().min(1),
  subtitle: z.string().min(1).optional(),
  /** Short honesty line under the reviews ("Every story here comes from a real client…"). */
  promise: z.string().min(1).optional(),
  /** Link to the full reviews page. */
  cta: ctaSchema.optional(),
  /** Invitation to past clients to share their experience (opens WhatsApp). */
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
