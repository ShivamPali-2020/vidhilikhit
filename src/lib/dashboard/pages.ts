import { isFeatureBuilt } from "@/config/features.config";
import { aboutPageConfig } from "@/config/pages/about.config";
import { contactPageConfig } from "@/config/pages/contact.config";
import { homePageConfig } from "@/config/pages/home.config";
import { horoscopePageConfig } from "@/config/pages/horoscope.config";
import { kundliMatchingPageConfig } from "@/config/pages/kundli-matching.config";
import { kundliPageConfig } from "@/config/pages/kundli.config";
import { manglikPageConfig } from "@/config/pages/manglik.config";
import { panchangPageConfig } from "@/config/pages/panchang.config";
import { remediesPageConfig } from "@/config/pages/remedies.config";
import { reviewsPageConfig } from "@/config/pages/reviews.config";
import { servicesPageConfig } from "@/config/pages/services.config";
import type { FeatureKey, PageConfig, PageKey } from "@/types";

/**
 * The website pages the dashboard can switch off or rearrange, in the order
 * the Pages list shows them. Their words are edited in `src/content/`, not
 * here.
 */
export type EditablePage = {
  key: PageKey;
  /** Its language-free path, shown under its name. */
  path: string;
  /** Its sections. */
  config: PageConfig;
  /** Hidden from the list while the page's feature is off. */
  feature?: FeatureKey;
  /** Whether its sections can be reordered and hidden (marketing pages, not the tools). */
  layout: boolean;
  /** It can be switched off on the website (its feature; the pages that share it follow). */
  canHide?: boolean;
};

const PAGES: EditablePage[] = [
  { key: "home", path: "/", config: homePageConfig, layout: true },
  { key: "about", path: "/about/", config: aboutPageConfig, feature: "about", layout: true, canHide: true },
  { key: "services", path: "/services/", config: servicesPageConfig, feature: "services", layout: true },
  { key: "remedies", path: "/remedies/", config: remediesPageConfig, feature: "remedies", layout: true, canHide: true },
  { key: "reviews", path: "/reviews/", config: reviewsPageConfig, feature: "reviews", layout: true, canHide: true },
  { key: "contact", path: "/contact/", config: contactPageConfig, feature: "contact", layout: true, canHide: true },
  { key: "kundli", path: "/kundli/", config: kundliPageConfig, feature: "kundli", layout: false, canHide: true },
  { key: "kundliMatching", path: "/kundli-matching/", config: kundliMatchingPageConfig, feature: "kundliMatching", layout: false, canHide: true },
  { key: "manglik", path: "/manglik-dosha/", config: manglikPageConfig, feature: "manglik", layout: false, canHide: true },
  { key: "panchang", path: "/panchang/", config: panchangPageConfig, feature: "panchang", layout: false, canHide: true },
  { key: "horoscope", path: "/horoscope/", config: horoscopePageConfig, feature: "horoscope", layout: false, canHide: true },
];

/** The pages that are built (pages switched off in the dashboard stay listed, to switch back on). */
export const editablePages = (): EditablePage[] => PAGES.filter((page) => isFeatureBuilt(page.feature));

/** One page whose sections can be changed, by key, if it's built. */
export const editablePage = (key: string | null): EditablePage | undefined => editablePages().find((page) => page.layout && page.key === key);

/** A section id spelled out as words, when its type has no name: "finalCta" → "Final cta". */
export const humanize = (key: string): string => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
