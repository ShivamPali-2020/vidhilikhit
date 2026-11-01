import { isFeatureOn } from "@/config/features.config";
import { navigationConfig } from "@/config/navigation.config";
import type { FeatureKey, NavItem } from "@/types";

/** Drops items whose feature is switched off. */
export const visibleNavItems = (items: readonly NavItem[]): NavItem[] =>
  items.filter((item) => isFeatureOn(item.feature));

/** Site paths that belong to a page that can be switched off (longest first, so `/kundli-matching/` wins over `/kundli`). */
const PAGE_FEATURES: [string, FeatureKey][] = [
  ["/kundli-matching/", "kundliMatching"],
  ["/manglik-dosha/", "manglik"],
  ["/horoscope/", "horoscope"],
  ["/panchang/", "panchang"],
  ["/remedies/", "remedies"],
  ["/reviews/", "reviews"],
  ["/review/", "reviews"],
  ["/contact/", "contact"],
  ["/kundli/", "kundli"],
  ["/about/", "about"],
];

/** The feature a language-free site path belongs to, if it can be switched off. */
export const featureOfPath = (href: string): FeatureKey | undefined => {
  const path = href.split(/[?#]/)[0] ?? "";
  return PAGE_FEATURES.find(([prefix]) => path === prefix || path.startsWith(prefix) || `${path}/` === prefix)?.[1];
};

/** False for a link to a page that's switched off (its button or link then steps aside). */
export const isPathOn = (href: string): boolean => !href.startsWith("/") || isFeatureOn(featureOfPath(href));

/**
 * The mobile tab bar only appears once it has at least three destinations;
 * with fewer, the header's menu covers navigation on its own.
 */
export const MIN_TAB_BAR_ITEMS = 3;

/** True when the mobile tab bar should be shown (and the page needs room for it). */
export const hasMobileTabBar = (): boolean =>
  visibleNavItems(navigationConfig.mobileTabBar).length >= MIN_TAB_BAR_ITEMS;
