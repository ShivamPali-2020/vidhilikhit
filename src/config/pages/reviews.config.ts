import type { PageConfig } from "@/types";

/** Reviews (`/reviews/`). Content: `src/content/<lang>/reviews-page.json`. */
export const reviewsPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "reviews", type: "reviews", variant: "wall", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
