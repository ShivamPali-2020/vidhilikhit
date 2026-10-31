import type { PageConfig } from "@/types";

/**
 * The account page (`/account/`): the sign-in card, or the account once signed in.
 * Content: `src/content/<lang>/account.json`. Not in the sitemap and never indexed.
 */
export const accountPageConfig = {
  sections: [{ id: "account", type: "account", enabled: true }],
} as const satisfies PageConfig;
