import type { Metadata } from "next";
import { getPublicEnv } from "@/config/env";
import { i18nConfig } from "@/config/i18n.config";
import { siteConfig } from "@/config/site.config";
import { alternatePaths, localizedHref } from "@/lib/i18n/paths";
import type { Locale, PageMeta } from "@/types";

/** Preview image shown when a page is shared (WhatsApp, Facebook, X…). Made from the logo. */
const SHARE_IMAGE = {
  url: "/og/vidhilikhit.jpg",
  width: 1200,
  height: 630,
  alt: `${siteConfig.name} by ${siteConfig.practice}`,
};

/** True when search engines may index this build (only the production site). */
export const isIndexable = (): boolean => getPublicEnv().siteEnv === "production";

/** Ownership tags for Google Search Console and Bing Webmaster Tools, when their tokens are set. */
const verificationTags = (): Metadata["verification"] => {
  const { googleSiteVerification: google, bingSiteVerification: bing } = getPublicEnv();
  return { google, other: bing ? { "msvalidate.01": bing } : {} };
};

/**
 * Metadata shared by every page of one language: base URL, title template,
 * robots rule and site-wide Open Graph details.
 */
export const buildSiteMetadata = (locale: Locale, tagline: string): Metadata => ({
  metadataBase: new URL(getPublicEnv().siteUrl),
  verification: verificationTags(),
  title: {
    default: `${siteConfig.name} - ${tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  applicationName: siteConfig.name,
  // Added to an iPhone's home screen, the app opens full-screen under this name (src/app/manifest.ts).
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: "default" },
  // Preview builds (workers.dev) stay out of search results so they never compete with the real domain.
  robots: isIndexable() ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: {
    siteName: siteConfig.name,
    locale: i18nConfig.settings[locale].ogLocale,
    type: "website",
    images: [SHARE_IMAGE],
  },
  // Large preview card when the link is shared (X/Twitter; WhatsApp reads Open Graph).
  twitter: { card: "summary_large_image", images: [SHARE_IMAGE] },
});

/**
 * Metadata for one page: title, description, canonical URL and `hreflang`
 * links to the same page in the other languages.
 *
 * @param path Language-free path of the page, e.g. "/" or "/kundli/".
 */
/** The longest description search engines show whole (Bing asks for 150–160 characters). */
export const DESCRIPTION_MAX = 160;

/** A description with more after it when both fit in `DESCRIPTION_MAX`, else the description alone. */
export const extendDescription = (text: string, more: string | undefined): string => {
  const longer = more ? `${text.trim()} ${more.trim()}` : text;
  return longer.length <= DESCRIPTION_MAX ? longer : text;
};

export const buildPageMetadata = (locale: Locale, path: string, meta: PageMeta): Metadata => ({
  title: meta.fullTitle ? { absolute: meta.fullTitle } : meta.title,
  description: meta.description,
  alternates: {
    canonical: localizedHref(locale, path),
    languages: {
      ...alternatePaths(path),
      "x-default": localizedHref(i18nConfig.defaultLocale, path),
    },
  },
  openGraph: {
    title: meta.fullTitle ?? meta.title,
    description: meta.description,
    url: localizedHref(locale, path),
    images: [SHARE_IMAGE],
  },
});
