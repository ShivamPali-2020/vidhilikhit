/**
 * Types for the files in `src/config/`.
 */
import type { GeoPlace, ManglikRule, NodeType } from "./astro";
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
  /** Practice name shown under the brand (also the firm's name in the footer, contact page and policies). */
  practice: string;
  /** Other names people search for (search engines read them from structured data). */
  alternateNames: readonly string[];
  /** The astrologer. */
  astrologer: {
    /** How the site calls him ("Siddhesh"). */
    name: string;
    /** His full name (Siddhesh Sharad Joshi): contact page, footer, policies, home page's Meet section. */
    fullName: string;
    yearsOfPractice: number;
  };
  contact: ContactDetails;
  /** The phone field's country list (`src/lib/phone/`), as ISO codes. */
  phoneCountries: {
    /** Chosen when the field starts empty. */
    default: string;
    /** Listed first, where most clients call from. */
    popular: readonly string[];
  };
  /** Social profile URLs (empty until accounts exist). */
  social: { platform: string; url: string }[];
  /** Calendar year the site was first published, for the copyright line. */
  since: number;
  /** Who built the site: the footer's "Made with love by" line links to them. */
  credit: { name: string; url: string };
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

/** Pages Siddhesh can switch off from the dashboard (the free tools and the marketing pages). */
export type HideableFeature = Extract<FeatureKey, "kundli" | "kundliMatching" | "manglik" | "panchang" | "horoscope" | "remedies" | "about" | "reviews" | "contact">;

/** The `pages` document in the content store: the pages switched off on the website. */
export type PagesDocument = { hidden?: HideableFeature[] };

/**
 * How clients book (Settings → How clients book): on WhatsApp (the team adds
 * the booking; no online payments), or online on the website through the
 * payment gateway chosen in Settings.
 */
export type BookingMode = "whatsapp" | "online";

/** The `booking` document in the content store (owners only): the mode the website is built with. */
export type BookingModeDocument = { mode?: BookingMode };

/** Key of a label inside `ui.json` → `nav`. */
export type NavLabelKey = keyof UiDictionary["nav"];

/** Icon names the navigation may use (mapped to lucide icons in the components). */
export type NavIcon = "home" | "sparkles" | "sun" | "calendar" | "user" | "heart" | "shield";

/** One navigation link. `href` is language-free ("/kundli/"); the locale is added when rendered. */
export type NavItem = {
  label: NavLabelKey;
  href: string;
  /** Shown only when this feature is on. Items without a feature are always shown. */
  feature?: FeatureKey;
  icon?: NavIcon;
};

/** Key of a footer column heading inside `ui.json` → `footer.columns`. */
export type FooterColumnKey = keyof UiDictionary["footer"]["columns"];

/** Key of a trust badge label inside `ui.json` → `footer.badges`. */
export type FooterBadgeKey = keyof UiDictionary["footer"]["badges"];

/** Icon names for footer trust badges (mapped to lucide icons in the footer). */
export type BadgeIcon = "lock" | "video" | "shield" | "languages";

/** One footer column: fixed links, `"services"` to list every consultation or `"rashis"` for the twelve Rashifal pages. */
export type FooterColumn = {
  title: FooterColumnKey;
  links: NavItem[] | "services" | "rashis";
};

/** A trust badge under the footer columns. Hidden while its feature is off. */
export type FooterBadge = {
  icon: BadgeIcon;
  label: FooterBadgeKey;
  feature?: FeatureKey;
};

/** Navigation for header, mobile menu, mobile tab bar and footer. */
export type NavigationConfig = {
  /** Header links (from `lg`); `"tools"` is where the "Free tools" menu sits among them. */
  header: (NavItem | "tools")[];
  /** The free tools: a panel under "Free tools" on desktop, a grid of tiles in the menu sheet. */
  tools: NavItem[];
  /** The menu sheet's "More" links, under the tools. */
  mobileMenuExtras: NavItem[];
  /** Phones' bottom bar; a "Menu" button that opens the menu sheet is added after these. */
  mobileTabBar: NavItem[];
  /** Gold "Book Now" button in the header. */
  headerCta: NavItem;
  footer: {
    columns: FooterColumn[];
    badges: FooterBadge[];
  };
};

/** Settings for the astrology engine (`src/config/astro.config.ts`). */
export type AstroConfig = {
  nodeType: NodeType;
  /** Days in a Vimshottari dasha year. */
  dashaYearDays: number;
  /** IANA zone that defines "today", "this week" and "this month" for the Rashifal. */
  timeZone: string;
  /** Starting place for the Panchang and "Today in the Sky". */
  defaultPlace: GeoPlace;
  manglik: ManglikRule;
  /** Lowest guna total (of 36) for each Kundli Milan verdict; below `average` is "low". */
  milanVerdicts: { excellent: number; good: number; average: number };
};
