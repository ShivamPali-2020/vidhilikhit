"use client";

import Link from "next/link";
import { navigationConfig } from "@/config/navigation.config";
import { isFeatureOn } from "@/config/features.config";
import { useScrolledPast } from "@/hooks/use-scrolled-past";
import { localizedHref } from "@/lib/i18n/paths";
import { visibleNavItems } from "@/lib/navigation";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { ButtonLink } from "../Button";
import { Container } from "../Container";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { LocalizedLink } from "../LocalizedLink";
import { Logo } from "../logo/Logo";
import { ThemeToggle } from "../ThemeToggle";

type HeaderProps = {
  locale: Locale;
  dict: UiDictionary;
};

/** Scroll distance (px) after which the header turns frosted. */
const SCROLL_THRESHOLD = 12;

/**
 * Site header. Transparent over the hero, frosted glass once the page scrolls.
 * Links come from `navigation.config.ts` and appear as their features go live.
 */
export function Header({ locale, dict }: HeaderProps) {
  const scrolled = useScrolledPast(SCROLL_THRESHOLD);

  const links = visibleNavItems(navigationConfig.header);
  const cta = isFeatureOn(navigationConfig.headerCta.feature) ? navigationConfig.headerCta : null;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled ? "border-border/70 bg-bg/75 backdrop-blur-md" : "border-transparent bg-transparent",
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-3 md:h-20">
        <Link
          href={localizedHref(locale, "/")}
          aria-label={dict.a11y.home}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Logo variant="lockup" className="h-8 w-auto md:h-10" />
        </Link>

        {links.length > 0 ? (
          <nav aria-label={dict.a11y.mainNavigation} className="hidden lg:block">
            <ul className="flex items-center gap-7 text-sm font-medium">
              {links.map((item) => (
                <li key={item.href}>
                  <LocalizedLink
                    href={item.href}
                    locale={locale}
                    className="text-muted transition-colors hover:text-fg"
                  >
                    {dict.nav[item.label]}
                  </LocalizedLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher locale={locale} label={dict.language.label} />
          <ThemeToggle labels={dict.theme} />
          {cta ? (
            <ButtonLink href={cta.href} locale={locale} size="md" className="ml-1 hidden sm:inline-flex">
              {dict.nav[cta.label]}
            </ButtonLink>
          ) : null}
        </div>
      </Container>
    </header>
  );
}
