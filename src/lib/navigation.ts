import { isFeatureOn } from "@/config/features.config";
import { navigationConfig } from "@/config/navigation.config";
import type { NavItem } from "@/types";

/** Drops items whose feature is switched off. */
export const visibleNavItems = (items: readonly NavItem[]): NavItem[] =>
  items.filter((item) => isFeatureOn(item.feature));

/**
 * The mobile tab bar only appears once it has at least three destinations;
 * with fewer, the header's menu covers navigation on its own.
 */
export const MIN_TAB_BAR_ITEMS = 3;

/** True when the mobile tab bar should be shown (and the page needs room for it). */
export const hasMobileTabBar = (): boolean =>
  visibleNavItems(navigationConfig.mobileTabBar).length >= MIN_TAB_BAR_ITEMS;
