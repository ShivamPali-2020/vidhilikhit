import type { MetadataRoute } from "next";
import { getPublicEnv } from "@/config/env";
import { i18nConfig } from "@/config/i18n.config";
import { alternatePaths, localizedHref } from "@/lib/i18n/paths";

export const dynamic = "force-static";

/** Language-free paths of every public page. Grows as pages are added. */
const PAGES = ["/"];

/** `sitemap.xml` with every page in every language, linked as alternates. */
export default function sitemap(): MetadataRoute.Sitemap {
  const { siteUrl } = getPublicEnv();
  return PAGES.flatMap((path) => {
    const languages = Object.fromEntries(
      Object.entries(alternatePaths(path)).map(([locale, href]) => [locale, `${siteUrl}${href}`]),
    );
    return i18nConfig.locales.map((locale) => ({
      url: `${siteUrl}${localizedHref(locale, path)}`,
      alternates: { languages },
    }));
  });
}
