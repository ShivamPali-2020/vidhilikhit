import type { PageConfig } from "@/types";

/**
 * Consultations page (`/services/`). Content: `src/content/<lang>/services-page.json`.
 * No page hero: the consultations open the page (`pageTitle`), so on a phone
 * the title, the life-area chips and the first consultation share the first
 * screen.
 */
export const servicesPageConfig = {
  sections: [
    { id: "all", type: "consultations", variant: "grid", enabled: true },
    { id: "journey", type: "journey", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
