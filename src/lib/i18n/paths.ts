import { i18nConfig, isLocale } from "@/config/i18n.config";
import type { Locale } from "@/types";

/** True for links that leave the site or aren't page paths (`https:`, `tel:`, `mailto:`, `#…`). */
export const isExternalOrAnchor = (href: string): boolean => !href.startsWith("/");

/**
 * Adds the language prefix to a site path: `("hi", "/kundli/")` → `"/hi/kundli/"`.
 * External links and in-page anchors are returned unchanged.
 */
export const localizedHref = (locale: Locale, href: string): string =>
  isExternalOrAnchor(href) ? href : `/${locale}${href === "/" ? "/" : href}`;

/**
 * Swaps the language in the current path, keeping the rest:
 * `("/en/kundli/", "mr")` → `"/mr/kundli/"`. Paths without a language get one.
 */
export const switchLocaleInPath = (pathname: string, locale: Locale): string => {
  const segments = pathname.split("/");
  const first = segments[1] ?? "";
  if (isLocale(first)) {
    segments[1] = locale;
    return segments.join("/") || `/${locale}/`;
  }
  return `/${locale}${pathname === "/" ? "/" : pathname}`;
};

/** All languages with their path for the same page (used for `hreflang`). */
export const alternatePaths = (path: string): Record<Locale, string> =>
  Object.fromEntries(
    i18nConfig.locales.map((locale) => [locale, localizedHref(locale, path)]),
  ) as Record<Locale, string>;
