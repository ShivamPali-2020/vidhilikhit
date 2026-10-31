"use client";

import { LayoutGrid, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import { navigationConfig } from "@/config/navigation.config";
import { localizedHref } from "@/lib/i18n/paths";
import { MIN_TAB_BAR_ITEMS, visibleNavItems } from "@/lib/navigation";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { LocalizedLink } from "../LocalizedLink";
import { openMenu } from "./menu-events";
import { NAV_ICONS } from "./nav-icons";

type MobileTabBarProps = {
  locale: Locale;
  dict: UiDictionary;
};

const TAB_CLASS = "flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors";

/**
 * App-style bottom navigation on phones: the main destinations, then "Menu",
 * which opens the menu sheet from the bottom (everything else, in thumb
 * reach). Hidden until enough of its destinations are live (see
 * `features.config.ts`).
 */
export function MobileTabBar({ locale, dict }: MobileTabBarProps) {
  const pathname = usePathname();
  const items = visibleNavItems(navigationConfig.mobileTabBar);
  if (items.length < MIN_TAB_BAR_ITEMS) return null;

  return (
    <nav
      aria-label={dict.a11y.mobileNavigation}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="flex items-stretch justify-around">
        {items.map((item) => {
          const Icon = item.icon ? NAV_ICONS[item.icon] : Sparkles;
          const href = localizedHref(locale, item.href);
          const active = item.href === "/" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={item.href} className="flex-1">
              <LocalizedLink
                href={item.href}
                locale={locale}
                aria-current={active ? "page" : undefined}
                className={cn(TAB_CLASS, active ? "text-accent-ink" : "text-muted hover:text-fg")}
              >
                <Icon className="size-5" aria-hidden />
                {dict.nav[item.label]}
              </LocalizedLink>
            </li>
          );
        })}
        <li className="flex-1">
          <button type="button" onClick={openMenu} aria-haspopup="dialog" className={cn(TAB_CLASS, "text-muted hover:text-fg")}>
            <LayoutGrid className="size-5" aria-hidden />
            {dict.menu.title}
          </button>
        </li>
      </ul>
    </nav>
  );
}
