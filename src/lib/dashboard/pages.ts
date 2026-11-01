import { isFeatureBuilt } from "@/config/features.config";
import { aboutPageConfig } from "@/config/pages/about.config";
import { contactPageConfig } from "@/config/pages/contact.config";
import { homePageConfig } from "@/config/pages/home.config";
import { horoscopePageConfig, horoscopeRashiPageConfig } from "@/config/pages/horoscope.config";
import { kundliMatchingPageConfig } from "@/config/pages/kundli-matching.config";
import { kundliPageConfig } from "@/config/pages/kundli.config";
import { legalPageConfig } from "@/config/pages/legal.config";
import { manglikPageConfig } from "@/config/pages/manglik.config";
import { panchangPageConfig } from "@/config/pages/panchang.config";
import { remediesPageConfig } from "@/config/pages/remedies.config";
import { reviewPageConfig } from "@/config/pages/review.config";
import { reviewsPageConfig } from "@/config/pages/reviews.config";
import { servicePageConfig } from "@/config/pages/service.config";
import { servicesPageConfig } from "@/config/pages/services.config";
import { servicesConfig } from "@/config/services.config";
import type { FeatureKey, PageConfig, PageKey } from "@/types";

/**
 * The website pages whose words Siddhesh can edit in the dashboard, in the
 * order the Pages list shows them. The booking and account pages are left
 * out: their words are the site's working labels, not page content.
 */
export type EditablePage = {
  key: PageKey;
  /** Language-free path the preview opens (one consultation's page for the shared consultation words). */
  path: string;
  /** Its sections (and their schemas, through the section registry). */
  config: PageConfig;
  /** Hidden from the list while the page's feature is off. */
  feature?: FeatureKey;
  /** Whether its sections can be reordered and hidden (marketing pages, not the tools or policies). */
  layout: boolean;
  /** Which group the list puts it in. */
  group: "main" | "tools" | "policies";
  /** It can be switched off on the website (its feature; the pages that share it follow). */
  canHide?: boolean;
};

const PAGES: EditablePage[] = [
  { key: "home", path: "/", config: homePageConfig, layout: true, group: "main" },
  { key: "about", path: "/about/", config: aboutPageConfig, feature: "about", layout: true, group: "main", canHide: true },
  { key: "services", path: "/services/", config: servicesPageConfig, feature: "services", layout: true, group: "main" },
  { key: "service", path: `/services/${servicesConfig[0].slug}/`, config: servicePageConfig, feature: "services", layout: false, group: "main" },
  { key: "remedies", path: "/remedies/", config: remediesPageConfig, feature: "remedies", layout: true, group: "main", canHide: true },
  { key: "reviews", path: "/reviews/", config: reviewsPageConfig, feature: "reviews", layout: true, group: "main", canHide: true },
  { key: "review", path: "/review/", config: reviewPageConfig, feature: "reviews", layout: false, group: "main" },
  { key: "contact", path: "/contact/", config: contactPageConfig, feature: "contact", layout: true, group: "main", canHide: true },
  { key: "kundli", path: "/kundli/", config: kundliPageConfig, feature: "kundli", layout: false, group: "tools", canHide: true },
  { key: "kundliMatching", path: "/kundli-matching/", config: kundliMatchingPageConfig, feature: "kundliMatching", layout: false, group: "tools", canHide: true },
  { key: "manglik", path: "/manglik-dosha/", config: manglikPageConfig, feature: "manglik", layout: false, group: "tools", canHide: true },
  { key: "panchang", path: "/panchang/", config: panchangPageConfig, feature: "panchang", layout: false, group: "tools", canHide: true },
  { key: "horoscope", path: "/horoscope/", config: horoscopePageConfig, feature: "horoscope", layout: false, group: "tools", canHide: true },
  { key: "horoscopeRashi", path: "/horoscope/today/mesh/", config: horoscopeRashiPageConfig, feature: "horoscope", layout: false, group: "tools" },
  { key: "privacy", path: "/privacy/", config: legalPageConfig, layout: false, group: "policies" },
  { key: "terms", path: "/terms/", config: legalPageConfig, layout: false, group: "policies" },
  { key: "refund", path: "/refund-policy/", config: legalPageConfig, layout: false, group: "policies" },
  { key: "disclaimer", path: "/disclaimer/", config: legalPageConfig, layout: false, group: "policies" },
];

/** The editable pages that are built (pages switched off in the dashboard stay listed, to switch back on). */
export const editablePages = (): EditablePage[] => PAGES.filter((page) => isFeatureBuilt(page.feature));

/** One editable page by key, if it's switched on. */
export const editablePage = (key: string | null): EditablePage | undefined => editablePages().find((page) => page.key === key);
