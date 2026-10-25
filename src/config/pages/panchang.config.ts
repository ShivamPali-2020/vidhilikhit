import type { PageConfig } from "@/types";

/** Panchang page (`/panchang/`). Content: `src/content/<lang>/panchang.json`. */
export const panchangPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "tool", type: "panchang-tool", enabled: true },
    { id: "faq", type: "faq", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
