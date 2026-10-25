import type { PageConfig } from "@/types";

/** About Siddhesh (`/about/`). Content: `src/content/<lang>/about.json`. */
export const aboutPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "mandala", enabled: true },
    { id: "story", type: "meet-siddhesh", variant: "story", enabled: true },
    { id: "reviews", type: "reviews", variant: "showcase", enabled: true },
    { id: "ask", type: "final-cta", enabled: true },
  ],
} as const satisfies PageConfig;
