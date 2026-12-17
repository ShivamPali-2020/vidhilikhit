import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { i18nConfig } from "@/config/i18n.config";
import { sitePages } from "@/config/pages";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { alternatePaths, localizedHref } from "@/lib/i18n/paths";
import { freshLastModified, istDay } from "@/lib/seo/fresh-pages";

export const dynamic = "force-static";

/** Language-free paths of every live public page, including each consultation and Rashifal page (the year's too). */
const livePaths = (): string[] => [
  ...sitePages.filter((page) => isFeatureOn(page.feature)).map((page) => page.path),
  ...(isFeatureOn("services") ? getSingleServices("en").map((service) => `/services/${service.slug}/`) : []),
  ...(isFeatureOn("horoscope")
    ? [...rashifalPeriods, ...rashifalYears.map(String)].flatMap((period) => rashiSlugs.map((rashi) => `/horoscope/${period}/${rashi}/`))
    : []),
];

/**
 * `sitemap.xml` with every page in every language, linked as alternates. The
 * pages that change with the day (`fresh-pages.ts`) carry the build day as
 * `lastmod` (the daily rebuild makes them again each morning).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const { siteUrl } = getPublicEnv();
  const today = istDay(Date.now());
  return livePaths().flatMap((path) => {
    const languages = Object.fromEntries(
      Object.entries(alternatePaths(path)).map(([locale, href]) => [locale, `${siteUrl}${href}`]),
    );
    const lastModified = freshLastModified(path, today);
    return i18nConfig.locales.map((locale) => ({
      url: `${siteUrl}${localizedHref(locale, path)}`,
      ...(lastModified ? { lastModified } : {}),
      alternates: { languages },
    }));
  });
}
