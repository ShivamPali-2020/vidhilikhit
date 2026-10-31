import { z } from "zod";
import type { Locale, PageContent, PageKey } from "@/types";

/**
 * Seed content per page and language. In Phase 5 the build reads published
 * content from Supabase instead; these files remain the first seed.
 */
const pageContent: Record<PageKey, Record<Locale, () => Promise<unknown>>> = {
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
};

/** Shape every page file must have; section content is validated by each section's schema. */
const pageContentSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    fullTitle: z.string().min(1).optional(),
    description: z.string().min(1).max(200),
    breadcrumb: z.string().min(1).optional(),
  }),
  sections: z.record(z.string(), z.unknown()),
});

/**
 * Loads and validates one page's content. Throws (failing the build) when the
 * file is malformed, so broken content never reaches the live site.
 */
export const getPageContent = async (page: PageKey, locale: Locale): Promise<PageContent> => {
  const raw = await pageContent[page][locale]();
  const result = pageContentSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid content in src/content/${locale}/${page}.json:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
};
