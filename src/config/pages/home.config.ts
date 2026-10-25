import type { PageConfig } from "@/types";

/**
 * Home page layout: sections in display order. Content for each section lives
 * in `src/content/<lang>/home.json` under `sections.<id>`.
 * "Today in the Sky", the free-tools grid and the Rashifal wheel join in
 * Phase 2 with the astrology engine (docs/PLAN.md §6).
 */
export const homePageConfig = {
  sections: [
    { id: "hero", type: "hero", variant: "default", enabled: true },
    { id: "consultations", type: "consultations", variant: "carousel", enabled: true },
    { id: "meet-siddhesh", type: "meet-siddhesh", variant: "default", enabled: true },
    { id: "journey", type: "journey", enabled: true },
    { id: "reviews", type: "reviews", variant: "showcase", enabled: true },
    { id: "remedies", type: "remedies", variant: "teaser", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
