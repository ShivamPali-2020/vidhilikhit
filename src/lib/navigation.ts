import { isFeatureOn } from "@/config/features.config";
import { navigationConfig } from "@/config/navigation.config";
import type { NavItem } from "@/types";

/** Drops items whose feature is switched off. */
export const visibleNavItems = (items: readonly NavItem[]): NavItem[] =>
  items.filter((item) => isFeatureOn(item.feature));

/** The mobile tab bar only appears once it has at least two destinations. */
export const MIN_TAB_BAR_ITEMS = 2;

/** True when the mobile tab bar should be shown (and the page needs room for it). */
export const hasMobileTabBar = (): boolean =>
  visibleNavItems(navigationConfig.mobileTabBar).length >= MIN_TAB_BAR_ITEMS;
