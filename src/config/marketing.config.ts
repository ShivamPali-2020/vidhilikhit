import type { LinkPlace, LinkPlaceKey, MarketingPeriod } from "@/types";

/**
 * The dashboard's Marketing page (docs/dashboard/marketing.md): where links
 * are posted and the tags each place fills in, always spelled the same way
 * (docs/dashboard/insights-tracking.md → naming), the pages a link can open,
 * and the starter links. The words for each are in `src/content/dashboard.json` → `marketing`.
 */

/** New link, step 1: the places, in order. Other asks where (its source is typed). */
export const LINK_PLACES: readonly LinkPlace[] = [
  { key: "instagram-bio", platform: "instagram", source: "instagram", medium: "social", content: "bio" },
  { key: "instagram-story", platform: "instagram", source: "instagram", medium: "social", content: "story" },
  { key: "instagram-post", platform: "instagram", source: "instagram", medium: "social", content: "post" },
  { key: "facebook", platform: "facebook", source: "facebook", medium: "social", content: "post" },
  { key: "youtube", platform: "youtube", source: "youtube", medium: "social", content: "description" },
  { key: "whatsapp-status", platform: "whatsapp", source: "whatsapp", medium: "status", content: null },
  { key: "google-listing", platform: "google", source: "google-business", medium: "listing", content: null },
  { key: "print", platform: "print", source: "qr", medium: "print", content: "visiting-card" },
  { key: "other", platform: "other", source: null, medium: null, content: null },
];

/** One tap on the empty page (and atop step 1): each opens the home page in English. */
export const STARTER_LINKS: readonly LinkPlaceKey[] = ["instagram-bio", "google-listing", "print", "whatsapp-status"];

/** New link, step 2: the free tools a link can open (their paths after the language). */
export const LINK_TOOLS = ["kundli", "kundli-matching", "manglik-dosha", "panchang", "horoscope"] as const;

/** How far back the page counts (null: ever); 30 days at first. */
export const MARKETING_PERIODS: readonly MarketingPeriod[] = [7, 30, 90, null];
export const DEFAULT_MARKETING_PERIOD: MarketingPeriod = 30;

/** Badges and tips (`src/lib/marketing/cards.ts`). */
export const MARKETING_RULES = {
  /** "New" for a link's first days. */
  newDays: 7,
  /** "Quiet" after this many days without a visit. */
  quietDays: 14,
  /** "Has it been posted?" once a link is this old without a visit. */
  unpostedDays: 2,
  /** "Many visits but no chats" from this many visits. */
  manyVisits: 20,
  /** "Paste the website code" from this many chats without a booking. */
  manyChats: 3,
} as const;
