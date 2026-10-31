import type { PageConfig } from "@/types";

/** Free Janam Kundli page (`/kundli/`). Content: `src/content/<lang>/kundli.json`. */
export const kundliPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "tool", type: "kundli-tool", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
