import type { PageConfig } from "@/types";

/** Remedies (`/remedies/`). Content: `src/content/<lang>/remedies-page.json`. */
export const remediesPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "remedies", type: "remedies", variant: "full", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
