import type { PageConfig } from "@/types";

/** Manglik check page (`/manglik-dosha/`). Content: `src/content/<lang>/manglik.json`. */
export const manglikPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "tool", type: "manglik-tool", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
