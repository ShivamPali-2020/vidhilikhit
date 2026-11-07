import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { i18nConfig } from "@/config/i18n.config";
import { sitePages } from "@/config/pages";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { alternatePaths, localizedHref } from "@/lib/i18n/paths";

export const dynamic = "force-static";

/** Language-free paths of every live public page, including each consultation and Rashifal page. */
const livePaths = (): string[] => [
  ...sitePages.filter((page) => isFeatureOn(page.feature)).map((page) => page.path),
  ...(isFeatureOn("services") ? getSingleServices("en").map((service) => `/services/${service.slug}/`) : []),
  ...(isFeatureOn("horoscope")
    ? rashifalPeriods.flatMap((period) => rashiSlugs.map((rashi) => `/horoscope/${period}/${rashi}/`))
    : []),
];

/** `sitemap.xml` with every page in every language, linked as alternates. */
export default function sitemap(): MetadataRoute.Sitemap {
  const { siteUrl } = getPublicEnv();
  return livePaths().flatMap((path) => {
    const languages = Object.fromEntries(
      Object.entries(alternatePaths(path)).map(([locale, href]) => [locale, `${siteUrl}${href}`]),
    );
    return i18nConfig.locales.map((locale) => ({
      url: `${siteUrl}${localizedHref(locale, path)}`,
      alternates: { languages },
    }));
  });
}
