import type { PageConfig } from "@/types";

/** Consultations page (`/services/`). Content: `src/content/<lang>/services-page.json`. */
export const servicesPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "all", type: "consultations", variant: "grid", enabled: true },
    { id: "journey", type: "journey", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
