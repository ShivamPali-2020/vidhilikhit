import type { PageConfig } from "@/types";

/**
 * Sections shared by every consultation page (`/services/<slug>/`), shown
 * after the consultation's own details. Content: `service-page.json`.
 */
export const servicePageConfig = {
  sections: [
    { id: "journey", type: "journey", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
