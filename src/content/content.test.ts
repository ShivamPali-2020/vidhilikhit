import { describe, expect, it } from "vitest";
import { getSectionDefinition } from "@/components/section/registry";
import { i18nConfig } from "@/config/i18n.config";
import { navigationConfig } from "@/config/navigation.config";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import { rashifalDetailSchema } from "@/components/section/rashifal-detail/rashifal-detail.schema";
import { rashifalYearSchema } from "@/components/section/rashifal-year/rashifal-year.schema";
import { aboutPageConfig } from "@/config/pages/about.config";
import { accountPageConfig } from "@/config/pages/account.config";
import { contactPageConfig } from "@/config/pages/contact.config";
import { homePageConfig } from "@/config/pages/home.config";
import { horoscopePageConfig, horoscopeRashiPageConfig, horoscopeYearPageConfig } from "@/config/pages/horoscope.config";
import { kundliMatchingPageConfig } from "@/config/pages/kundli-matching.config";
import { kundliPageConfig } from "@/config/pages/kundli.config";
import { legalPageConfig } from "@/config/pages/legal.config";
import { manglikPageConfig } from "@/config/pages/manglik.config";
import { panchangPageConfig } from "@/config/pages/panchang.config";
import { reviewPageConfig } from "@/config/pages/review.config";
import { reviewsPageConfig } from "@/config/pages/reviews.config";
import { servicePageConfig } from "@/config/pages/service.config";
import { servicesPageConfig } from "@/config/pages/services.config";
import servicesEn from "@/content/en/services.json";
import servicesHi from "@/content/hi/services.json";
import servicesMr from "@/content/mr/services.json";
import { servicesConfig } from "@/config/services.config";
import { getReviews } from "@/lib/catalog/get-catalog";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { PageConfig, PageKey } from "@/types";

/** Every key path in a JSON object, e.g. ["brand.name", "nav.home", …]. */
const keyPaths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

/** Each content file and the page layout that renders it. */
const pages: [PageKey, PageConfig][] = [
  ["home", homePageConfig],
  ["account", accountPageConfig],
  ["services", servicesPageConfig],
  ["service", servicePageConfig],
  ["about", aboutPageConfig],
  ["reviews", reviewsPageConfig],
  ["review", reviewPageConfig],
  ["contact", contactPageConfig],
  ["privacy", legalPageConfig],
  ["terms", legalPageConfig],
  ["refund", legalPageConfig],
  ["disclaimer", legalPageConfig],
  ["kundli", kundliPageConfig],
  ["kundliMatching", kundliMatchingPageConfig],
  ["manglik", manglikPageConfig],
  ["panchang", panchangPageConfig],
  ["horoscope", horoscopePageConfig],
  ["horoscopeRashi", horoscopeRashiPageConfig],
  ["horoscopeYear", horoscopeYearPageConfig],
];

const slugs = new Set<string>(servicesConfig.map((service) => service.slug));

describe("content files", () => {
  it("has the same interface labels in every language", async () => {
    const english = keyPaths(await getDictionary("en")).sort();
    for (const locale of i18nConfig.locales) {
      expect(keyPaths(await getDictionary(locale)).sort(), `ui.json (${locale})`).toEqual(english);
    }
  });

  it.each(pages)("has valid %s content for every section in every language", async (page, config) => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent(page, locale);
      for (const section of config.sections) {
        const result = getSectionDefinition(section.type).schema.safeParse(sections[section.id]);
        expect(result.success, `${page} (${locale}) → ${section.id}: ${result.error?.message ?? ""}`).toBe(true);
      }
    }
  });

  it("gives phones the rashi row under the home hero, and computers Rashifal and Kundli Milan in the top menu", async () => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent("home", locale);
      expect((sections.hero as { rashis?: unknown }).rashis, `home hero rashis (${locale})`).toBeDefined();
    }
    const top = navigationConfig.header.map((item) => (item === "tools" ? item : item.href));
    expect(top).toEqual(["/services/", "/horoscope/", "/kundli-matching/", "tools", "/about/"]);
  });

  it("has valid words around each Rashifal reading in every language", async () => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent("horoscopeRashi", locale);
      const result = rashifalDetailSchema.safeParse(sections.reading);
      expect(result.success, `horoscope-rashi (${locale}): ${result.error?.message ?? ""}`).toBe(true);
    }
  });

  it("has valid words around each Rashifal year in every language", async () => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent("horoscopeYear", locale);
      const result = rashifalYearSchema.safeParse(sections.reading);
      expect(result.success, `horoscope-year (${locale}): ${result.error?.message ?? ""}`).toBe(true);
    }
  });

  it("has the booking and status pages' words in every language", async () => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent("book", locale);
      const result = bookingSchema.safeParse(sections.booking);
      expect(result.success, `book (${locale}): ${result.error?.message ?? ""}`).toBe(true);
    }
  });

  it("has the dashboard's words, with a line for every kind of booking change the backend records", () => {
    const kinds = getDashboardContent().booking.history.kinds;
    const recorded = ["payment_authorized", "payment_received", "payment_failed", "capture_failed", "payment_released", "hold_expired", "order_failed", "confirmed", "confirmed_new_time", "rescheduled", "resized"];
    for (const kind of [...recorded, "declined", "auto_declined", "cancelled_by_client", "refund_processed", "refund_failed", "completed", "meet_added", "details_changed", "reminder_sent", "review_asked", "made_by_owner", "paid_link", "cancelled_by_owner", "time_taken", "refunded_by_owner", "contact_updated", "details_changed_by_team", "direct_payment_changed"]) {
      expect(kinds[kind], kind).toBeTruthy();
    }
  });

  it("has a complete astrology vocabulary and Rashifal library in every language", async () => {
    const english = keyPaths(await getRashifalTemplates("en")).sort();
    for (const locale of i18nConfig.locales) {
      // Both loaders validate against their schemas and throw on a broken file.
      await expect(getAstroNames(locale)).resolves.toBeDefined();
      expect(keyPaths(await getRashifalTemplates(locale)).sort(), `rashifal.json (${locale})`).toEqual(english);
    }
  });

  it("has the same number of policy sections in every language", async () => {
    for (const page of ["privacy", "terms", "refund", "disclaimer"] as const) {
      const counts = await Promise.all(
        i18nConfig.locales.map(async (locale) => {
          const { sections } = await getPageContent(page, locale);
          return (sections.policy as { sections: unknown[] }).sections.length;
        }),
      );
      expect(new Set(counts).size, `${page}: ${counts.join(", ")}`).toBe(1);
    }
  });
});

describe("catalogs", () => {
  it("has text for every consultation in every language", () => {
    // The seed catalogs directly (not getServices), so combos published by Siddhesh
    // in the dashboard - which legitimately add services - don't fail this check.
    const seedItems: Record<string, Record<string, { name?: string; summary?: string }>> = {
      en: servicesEn.items,
      hi: servicesHi.items,
      mr: servicesMr.items,
    };
    for (const locale of i18nConfig.locales) {
      for (const slug of slugs) {
        const text = seedItems[locale]?.[slug];
        expect(text?.name?.trim(), `${locale}: ${slug} name`).toBeTruthy();
        expect(text?.summary?.trim(), `${locale}: ${slug} summary`).toBeTruthy();
      }
    }
  });

  it("has valid reviews that only reference real consultations", () => {
    for (const review of getReviews()) {
      if (review.service) expect(slugs.has(review.service), review.id).toBe(true);
    }
  });

  it("never shows sample reviews in a production build", () => {
    const file = {
      reviews: [
        { id: "real", name: "Real", lang: "en", text: "A real review." },
        { id: "sample", name: "Sample", lang: "en", text: "Placeholder.", sample: true },
      ],
    };
    const previous = process.env.NEXT_PUBLIC_SITE_ENV;
    try {
      process.env.NEXT_PUBLIC_SITE_ENV = "preview";
      expect(getReviews(file).map((review) => review.id)).toEqual(["real", "sample"]);
      process.env.NEXT_PUBLIC_SITE_ENV = "production";
      expect(getReviews(file).map((review) => review.id)).toEqual(["real"]);
    } finally {
      // Assigning undefined would store the string "undefined".
      if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_ENV;
      else process.env.NEXT_PUBLIC_SITE_ENV = previous;
    }
  });
});
