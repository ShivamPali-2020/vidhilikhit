import type { PageConfig } from "@/types";

/**
 * Home page layout: sections in display order. Content for each section lives
 * in `src/content/<lang>/home.json` under `sections.<id>`.
 * More sections are added here in Phase 1 (see docs/PLAN.md §6).
 */
export const homePageConfig = {
  sections: [{ id: "hero", type: "hero", variant: "default", enabled: true }],
} as const satisfies PageConfig;
