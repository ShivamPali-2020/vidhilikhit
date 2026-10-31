import type { Locale, PageKey } from "@/types";

/**
 * Each page's seed content file per language, loaded on demand (one chunk
 * each). Shared by the build (`getPageContent`) and the dashboard's page
 * editor, which lays its drafts over the same files. Holds no published
 * content, so client code may import it.
 */
export const pageSeeds: Record<PageKey, Record<Locale, () => Promise<unknown>>> = {
  home: {
    en: () => import("@/content/en/home.json").then((m) => m.default),
    hi: () => import("@/content/hi/home.json").then((m) => m.default),
    mr: () => import("@/content/mr/home.json").then((m) => m.default),
  },
  services: {
    en: () => import("@/content/en/services-page.json").then((m) => m.default),
    hi: () => import("@/content/hi/services-page.json").then((m) => m.default),
    mr: () => import("@/content/mr/services-page.json").then((m) => m.default),
  },
  service: {
    en: () => import("@/content/en/service-page.json").then((m) => m.default),
    hi: () => import("@/content/hi/service-page.json").then((m) => m.default),
    mr: () => import("@/content/mr/service-page.json").then((m) => m.default),
  },
  about: {
    en: () => import("@/content/en/about.json").then((m) => m.default),
    hi: () => import("@/content/hi/about.json").then((m) => m.default),
    mr: () => import("@/content/mr/about.json").then((m) => m.default),
  },
  remedies: {
    en: () => import("@/content/en/remedies-page.json").then((m) => m.default),
    hi: () => import("@/content/hi/remedies-page.json").then((m) => m.default),
    mr: () => import("@/content/mr/remedies-page.json").then((m) => m.default),
  },
  reviews: {
    en: () => import("@/content/en/reviews-page.json").then((m) => m.default),
    hi: () => import("@/content/hi/reviews-page.json").then((m) => m.default),
    mr: () => import("@/content/mr/reviews-page.json").then((m) => m.default),
  },
  contact: {
    en: () => import("@/content/en/contact.json").then((m) => m.default),
    hi: () => import("@/content/hi/contact.json").then((m) => m.default),
    mr: () => import("@/content/mr/contact.json").then((m) => m.default),
  },
  privacy: {
    en: () => import("@/content/en/privacy.json").then((m) => m.default),
    hi: () => import("@/content/hi/privacy.json").then((m) => m.default),
    mr: () => import("@/content/mr/privacy.json").then((m) => m.default),
  },
  terms: {
    en: () => import("@/content/en/terms.json").then((m) => m.default),
    hi: () => import("@/content/hi/terms.json").then((m) => m.default),
    mr: () => import("@/content/mr/terms.json").then((m) => m.default),
  },
  refund: {
    en: () => import("@/content/en/refund.json").then((m) => m.default),
    hi: () => import("@/content/hi/refund.json").then((m) => m.default),
    mr: () => import("@/content/mr/refund.json").then((m) => m.default),
  },
  disclaimer: {
    en: () => import("@/content/en/disclaimer.json").then((m) => m.default),
    hi: () => import("@/content/hi/disclaimer.json").then((m) => m.default),
    mr: () => import("@/content/mr/disclaimer.json").then((m) => m.default),
  },
  kundli: {
    en: () => import("@/content/en/kundli.json").then((m) => m.default),
    hi: () => import("@/content/hi/kundli.json").then((m) => m.default),
    mr: () => import("@/content/mr/kundli.json").then((m) => m.default),
  },
  kundliMatching: {
    en: () => import("@/content/en/kundli-matching.json").then((m) => m.default),
    hi: () => import("@/content/hi/kundli-matching.json").then((m) => m.default),
    mr: () => import("@/content/mr/kundli-matching.json").then((m) => m.default),
  },
  manglik: {
    en: () => import("@/content/en/manglik.json").then((m) => m.default),
    hi: () => import("@/content/hi/manglik.json").then((m) => m.default),
    mr: () => import("@/content/mr/manglik.json").then((m) => m.default),
  },
  panchang: {
    en: () => import("@/content/en/panchang.json").then((m) => m.default),
    hi: () => import("@/content/hi/panchang.json").then((m) => m.default),
    mr: () => import("@/content/mr/panchang.json").then((m) => m.default),
  },
  horoscope: {
    en: () => import("@/content/en/horoscope.json").then((m) => m.default),
    hi: () => import("@/content/hi/horoscope.json").then((m) => m.default),
    mr: () => import("@/content/mr/horoscope.json").then((m) => m.default),
  },
  horoscopeRashi: {
    en: () => import("@/content/en/horoscope-rashi.json").then((m) => m.default),
    hi: () => import("@/content/hi/horoscope-rashi.json").then((m) => m.default),
    mr: () => import("@/content/mr/horoscope-rashi.json").then((m) => m.default),
  },
  account: {
    en: () => import("@/content/en/account.json").then((m) => m.default),
    hi: () => import("@/content/hi/account.json").then((m) => m.default),
    mr: () => import("@/content/mr/account.json").then((m) => m.default),
  },
  book: {
    en: () => import("@/content/en/book.json").then((m) => m.default),
    hi: () => import("@/content/hi/book.json").then((m) => m.default),
    mr: () => import("@/content/mr/book.json").then((m) => m.default),
  },
  review: {
    en: () => import("@/content/en/review.json").then((m) => m.default),
    hi: () => import("@/content/hi/review.json").then((m) => m.default),
    mr: () => import("@/content/mr/review.json").then((m) => m.default),
  },
};

/** One page's seed content in one language (unchecked). */
export const loadPageSeed = (page: PageKey, locale: Locale): Promise<unknown> => pageSeeds[page][locale]();

/** A page's name in content store keys: lowercase with hyphens ("kundliMatching" → "kundli-matching"). */
export const storeName = (page: PageKey): string => page.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** The content store key of a page's text in one language (edited in the dashboard). */
export const pageKey = (page: PageKey, locale: Locale): string => `page:${storeName(page)}:${locale}`;

/** The content store key of a page's section order and visibility (all languages). */
export const layoutKey = (page: PageKey): string => `layout:${storeName(page)}`;
