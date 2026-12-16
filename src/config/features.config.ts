import bookingDocument from "@/generated/booking.json";
import pagesDocument from "@/generated/pages.json";
import { bookingModeOf } from "@/lib/content/booking-mode";
import type { BookingMode, FeatureFlags, FeatureKey, HideableFeature, PagesDocument } from "@/types";

/**
 * How clients book before an owner first chooses in Settings: the
 * `NEXT_PUBLIC_ONLINE_BOOKING` build variable ("on" / "off"), else online in
 * preview builds (the gateway's test keys) and WhatsApp in production.
 */
export const DEFAULT_BOOKING_MODE: BookingMode = (
  process.env.NEXT_PUBLIC_ONLINE_BOOKING ? process.env.NEXT_PUBLIC_ONLINE_BOOKING === "on" : process.env.NEXT_PUBLIC_SITE_ENV !== "production"
)
  ? "online"
  : "whatsapp";

/**
 * Insights in the dashboard (its menu item and page): the `NEXT_PUBLIC_INSIGHTS`
 * build variable ("on" / "off"), else on in preview builds and off in
 * production until its new dashboard is ready. The website's tracking runs
 * either way, so the numbers are there when it's switched on.
 */
export const INSIGHTS_ON: boolean = process.env.NEXT_PUBLIC_INSIGHTS ? process.env.NEXT_PUBLIC_INSIGHTS === "on" : process.env.NEXT_PUBLIC_SITE_ENV !== "production";

/** How clients book on this build: the published choice (Settings → How clients book), else the default. */
export const BOOKING_MODE: BookingMode = bookingModeOf(bookingDocument) ?? DEFAULT_BOOKING_MODE;

/**
 * Feature switches. A feature is turned on once its page is built; until then
 * every link to it is hidden from the header, tab bar and footer.
 */
export const featuresConfig = {
  services: true,
  // Online booking (the booking pages; off: the Book buttons open WhatsApp). See BOOKING_MODE.
  booking: BOOKING_MODE === "online",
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
