import type { ReviewFormContent, SectionDefinition } from "@/types";
import { ReviewForm } from "./ReviewForm";
import { reviewFormSchema, reviewFormVariants } from "./review-form.schema";

/** Registry entry for the review form. */
export const reviewFormSection: SectionDefinition<ReviewFormContent> = {
  schema: reviewFormSchema,
  variants: reviewFormVariants,
  component: ReviewForm,
};
