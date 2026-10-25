import type { PageConfig } from "@/types";

/**
 * Policy pages (privacy, terms, refunds, disclaimer) share one layout.
 * Content: `src/content/<lang>/{privacy,terms,refund,disclaimer}.json`.
 */
export const legalPageConfig = {
  sections: [
    { id: "hero", type: "page-hero", variant: "plain", enabled: true },
    { id: "policy", type: "legal", enabled: true },
  ],
} as const satisfies PageConfig;
