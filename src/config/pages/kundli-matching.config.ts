import type { PageConfig } from "@/types";

/** Kundli Milan page (`/kundli-matching/`). Content: `src/content/<lang>/kundli-matching.json`. */
export const kundliMatchingPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "tool", type: "milan-tool", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
