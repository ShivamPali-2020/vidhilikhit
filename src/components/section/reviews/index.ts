import type { ReviewsContent, SectionDefinition } from "@/types";
import { Reviews } from "./Reviews";
import { reviewsSchema, reviewsVariants } from "./reviews.schema";

/** Registry entry for the reviews section. */
export const reviewsSection: SectionDefinition<ReviewsContent> = {
  schema: reviewsSchema,
  variants: reviewsVariants,
  component: Reviews,
};
