"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationConfig } from "@/config/navigation.config";
import { isFeatureOn } from "@/config/features.config";
import { useScrolledPast } from "@/hooks/use-scrolled-past";
import { localizedHref } from "@/lib/i18n/paths";
import { hasMobileTabBar, visibleNavItems } from "@/lib/navigation";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { ButtonLink } from "../Button";
import { Container } from "../Container";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { LocalizedLink } from "../LocalizedLink";
import { OfferBanner } from "../offers/OfferBanner";
import { AnimatedLogo } from "../logo/AnimatedLogo";
import { ThemeToggle } from "../ThemeToggle";
import { AccountButton } from "./AccountButton";
import { MenuSheet } from "./MenuSheet";
import { ToolsMenu } from "./ToolsMenu";

type HeaderProps = {
  locale: Locale;
  dict: UiDictionary;
  /** Rashi names in this language, Mesh first (for the menu's "your rashi today"). */
  rashiNames: string[];
};

/** Scroll distance (px) after which the header turns frosted. */
const SCROLL_THRESHOLD = 12;

/** The look of a header link (also used by the "Free tools" button). */
const LINK_CLASS =
  "relative py-2 text-muted transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-accent-ink after:transition-transform after:duration-300 hover:text-fg hover:after:scale-x-100 aria-[current=page]:text-fg aria-[current=page]:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm";

/**
 * Site header. Transparent over the hero, frosted glass once the page scrolls.
 *
 * From `lg`: Consultations, Rashifal, Kundli Milan, "Free tools" (all five
 * tools in a panel, `ToolsMenu`) and About. Below `lg` the links move into the menu sheet
 * (`MenuSheet`): phones open it from the tab bar's "Menu", tablets from the
 * button here. The account button shows the person's initial once signed in.
 * Links come from `navigation.config.ts` and appear as their features go live.
 */
export function Header({ locale, dict, rashiNames }: HeaderProps) {
  const scrolled = useScrolledPast(SCROLL_THRESHOLD);
  const pathname = usePathname();

  const tools = visibleNavItems(navigationConfig.tools);
  const extras = visibleNavItems(navigationConfig.mobileMenuExtras);
  const cta = isFeatureOn(navigationConfig.headerCta.feature) ? navigationConfig.headerCta : null;
  const links = navigationConfig.header.filter((item) => (item === "tools" ? tools.length > 0 : isFeatureOn(item.feature)));
  // Phones without the tab bar (too few features live) keep the menu button in the header.
  const tabBar = hasMobileTabBar();

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled ? "border-border/70 bg-bg/75 backdrop-blur-md" : "border-transparent bg-transparent",
      )}
    >
      <OfferBanner labels={dict.offers} locale={locale} />
      <Container className="flex h-16 items-center justify-between gap-3 md:h-20">
        <Link
          href={localizedHref(locale, "/")}
          aria-label={dict.a11y.home}
          className="group shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {/* Smaller on the narrowest phones (under 360px), so the header never runs off the screen. */}
          <AnimatedLogo className="h-7 w-auto min-[360px]:h-9 md:h-12" />
        </Link>

        {links.length > 0 ? (
          <nav aria-label={dict.a11y.mainNavigation} className="hidden lg:block">
            <ul className="flex items-center gap-3 whitespace-nowrap text-sm font-medium xl:gap-6">
              {links.map((item) =>
                item === "tools" ? (
                  <li key="tools">
                    <ToolsMenu locale={locale} dict={dict} tools={tools} cta={cta} linkClassName={LINK_CLASS} />
                  </li>
                ) : (
                  <li key={item.href}>
                    <LocalizedLink
                      href={item.href}
                      locale={locale}
                      aria-current={pathname.startsWith(localizedHref(locale, item.href)) ? "page" : undefined}
                      className={LINK_CLASS}
                    >
                      {dict.nav[item.label]}
                    </LocalizedLink>
                  </li>
                ),
              )}
            </ul>
          </nav>
        ) : null}

        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher locale={locale} label={dict.language.label} />
          <ThemeToggle
            labels={dict.theme}
            className="border border-border/60 bg-surface/65 backdrop-blur-sm sm:border-transparent sm:bg-transparent sm:backdrop-blur-none"
          />
          {isFeatureOn("account") ? <AccountButton locale={locale} dict={dict} /> : null}
          {cta ? (
            <ButtonLink href={cta.href} locale={locale} size="md" className="ml-1 hidden whitespace-nowrap sm:inline-flex">
              {dict.nav[cta.label]}
            </ButtonLink>
          ) : null}
          <MenuSheet
            locale={locale}
            dict={dict}
            tools={tools}
            extras={extras}
            cta={cta}
            rashiNames={rashiNames}
            triggerClassName={tabBar ? "hidden md:inline-flex lg:hidden" : "inline-flex lg:hidden"}
          />
        </div>
      </Container>
    </header>
  );
}
