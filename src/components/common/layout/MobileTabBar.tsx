"use client";

import { CalendarDays, Heart, House, Sparkles, Sun, User, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { navigationConfig } from "@/config/navigation.config";
import { localizedHref } from "@/lib/i18n/paths";
import { MIN_TAB_BAR_ITEMS, visibleNavItems } from "@/lib/navigation";
import { cn } from "@/lib/utils/cn";
import type { Locale, NavIcon, UiDictionary } from "@/types";
import { LocalizedLink } from "../LocalizedLink";

const ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
  sparkles: Sparkles,
  sun: Sun,
  calendar: CalendarDays,
  user: User,
  heart: Heart,
};

type MobileTabBarProps = {
  locale: Locale;
  dict: UiDictionary;
};

/**
 * App-style bottom navigation on phones. Hidden until at least two of its
 * destinations are live (see `features.config.ts`).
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
          const Icon = item.icon ? ICONS[item.icon] : Sparkles;
          const href = localizedHref(locale, item.href);
          const active = item.href === "/" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={item.href} className="flex-1">
              <LocalizedLink
                href={item.href}
                locale={locale}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                  active ? "text-accent-ink" : "text-muted hover:text-fg",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {dict.nav[item.label]}
              </LocalizedLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
