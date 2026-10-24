import type { FeatureFlags, FeatureKey } from "@/types";

/**
 * Feature switches. A feature is turned on once its page is built; until then
 * every link to it is hidden from the header, tab bar and footer.
 */
export const featuresConfig = {
  services: false,
  booking: false,
  kundli: false,
  kundliMatching: false,
  manglik: false,
  panchang: false,
  horoscope: false,
  remedies: false,
  about: false,
  reviews: false,
  contact: false,
  account: false,
} as const satisfies FeatureFlags;

/** True when the feature is switched on, or when no feature is given. */
export const isFeatureOn = (feature?: FeatureKey): boolean =>
  feature === undefined || featuresConfig[feature];
