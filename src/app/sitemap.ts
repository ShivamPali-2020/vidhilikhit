import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { i18nConfig } from "@/config/i18n.config";
import { sitePages } from "@/config/pages";
import { servicesConfig } from "@/config/services.config";
import { alternatePaths, localizedHref } from "@/lib/i18n/paths";

export const dynamic = "force-static";

/** Language-free paths of every live public page, including each consultation. */
const livePaths = (): string[] => [
  ...sitePages.filter((page) => isFeatureOn(page.feature)).map((page) => page.path),
  ...(isFeatureOn("services") ? servicesConfig.map((service) => `/services/${service.slug}/`) : []),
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
