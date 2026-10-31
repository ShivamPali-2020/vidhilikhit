import type { FeatureFlags, FeatureKey } from "@/types";

/**
 * Feature switches. A feature is turned on once its page is built; until then
 * every link to it is hidden from the header, tab bar and footer.
 */
export const featuresConfig = {
  services: true,
  // Online booking with Razorpay test keys on preview builds; set to true for launch once live keys are in.
  booking: process.env.NEXT_PUBLIC_SITE_ENV !== "production",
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

/** True when the feature is switched on, or when no feature is given. */
export const isFeatureOn = (feature?: FeatureKey): boolean =>
  feature === undefined || featuresConfig[feature];
