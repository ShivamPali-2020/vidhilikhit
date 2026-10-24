/**
 * Types for the files in `src/config/`.
 */
import type { UiDictionary } from "./content";

/** Contact details shown in the footer, contact page and structured data. */
export type ContactDetails = {
  /** Display format, e.g. "+91 83295 59951". */
  phoneDisplay: string;
  /** E.164 format for `tel:` links, e.g. "+918329559951". */
  phoneE164: string;
  /** WhatsApp number in international format without "+", e.g. "918329559951". */
  whatsapp: string;
  email: string;
  address: {
    street: string;
    city: string;
    region: string;
    postalCode: string;
    /** ISO 3166-1 alpha-2 country code. */
    country: string;
  };
};

/** Brand and business facts used across the site. */
export type SiteConfig = {
  /** Brand name, as in the logo. */
  name: string;
  /** Practice name shown under the brand. */
  practice: string;
  /** The astrologer. */
  astrologer: {
    name: string;
    yearsOfPractice: number;
  };
  contact: ContactDetails;
  /** Social profile URLs (empty until accounts exist). */
  social: { platform: string; url: string }[];
  /** Calendar year the site was first published, for the copyright line. */
  since: number;
};

/** Pages and tools that can be switched on as they are built. */
export type FeatureKey =
  | "services"
  | "booking"
  | "kundli"
  | "kundliMatching"
  | "manglik"
  | "panchang"
  | "horoscope"
  | "remedies"
  | "about"
  | "reviews"
  | "contact"
  | "account";

/** On/off switch for every feature. Hidden features disappear from navigation. */
export type FeatureFlags = Record<FeatureKey, boolean>;

/** Key of a label inside `ui.json` → `nav`. */
export type NavLabelKey = keyof UiDictionary["nav"];

/** Icon names the navigation may use (mapped to lucide icons in the components). */
export type NavIcon = "home" | "sparkles" | "sun" | "calendar" | "user" | "heart";

/** One navigation link. `href` is language-free ("/kundli/"); the locale is added when rendered. */
export type NavItem = {
  label: NavLabelKey;
  href: string;
  /** Shown only when this feature is on. Items without a feature are always shown. */
  feature?: FeatureKey;
  icon?: NavIcon;
};

/** Navigation for header, mobile tab bar and the header's call-to-action. */
export type NavigationConfig = {
  header: NavItem[];
  mobileTabBar: NavItem[];
  /** Gold "Book Now" button in the header. */
  headerCta: NavItem;
};
