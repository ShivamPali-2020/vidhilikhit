import pagesDocument from "@/generated/pages.json";
import type { FeatureFlags, FeatureKey, HideableFeature, PagesDocument } from "@/types";

/**
 * Feature switches. A feature is turned on once its page is built; until then
 * every link to it is hidden from the header, tab bar and footer.
 */
export const featuresConfig = {
  services: true,
  // Online booking: `NEXT_PUBLIC_ONLINE_BOOKING` ("on" / "off", a build variable), else on in preview builds
  // (the gateway's test keys) and off in production until it's set to "on" once live keys are tested.
  booking: process.env.NEXT_PUBLIC_ONLINE_BOOKING ? process.env.NEXT_PUBLIC_ONLINE_BOOKING === "on" : process.env.NEXT_PUBLIC_SITE_ENV !== "production",
  kundli: true,
  kundliMatching: true,
  manglik: true,
  panchang: true,
  horoscope: true,
  remedies: true,
  about: true,
  reviews: true,
  contact: true,
  account: true,
} as const satisfies FeatureFlags;

/** Pages Siddhesh can switch off in the dashboard (Pages → "Show this page on the website"). */
export const HIDEABLE_FEATURES: readonly HideableFeature[] = ["kundli", "kundliMatching", "manglik", "panchang", "horoscope", "remedies", "about", "reviews", "contact"];

/** The pages switched off in the dashboard, as published (`src/generated/pages.json`, written before the build). */
const hidden = new Set<FeatureKey>(
  ((pagesDocument as PagesDocument).hidden ?? []).filter((feature) => (HIDEABLE_FEATURES as readonly string[]).includes(feature)),
);

/** True when the feature is built (switched on here), whatever the dashboard says. */
export const isFeatureBuilt = (feature?: FeatureKey): boolean => feature === undefined || featuresConfig[feature];

/**
 * True when the feature is switched on (here) and not switched off in the
 * dashboard, or when no feature is given. Off: its page shows "not found"
 * and every link to it disappears.
 */
export const isFeatureOn = (feature?: FeatureKey): boolean => isFeatureBuilt(feature) && !(feature && hidden.has(feature));
