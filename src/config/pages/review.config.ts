import type { PageConfig } from "@/types";

/** Share your experience (`/review/`): the review form. Content: `src/content/<lang>/review.json`. */
export const reviewPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "plain", enabled: true },
    { id: "form", type: "review-form", enabled: true },
  ],
} as const satisfies PageConfig;
