import { describe, expect, it } from "vitest";
import { getSectionDefinition } from "@/components/section/registry";
import { i18nConfig } from "@/config/i18n.config";
import { aboutPageConfig } from "@/config/pages/about.config";
import { contactPageConfig } from "@/config/pages/contact.config";
import { homePageConfig } from "@/config/pages/home.config";
import { legalPageConfig } from "@/config/pages/legal.config";
import { remediesPageConfig } from "@/config/pages/remedies.config";
import { reviewsPageConfig } from "@/config/pages/reviews.config";
import { servicePageConfig } from "@/config/pages/service.config";
import { servicesPageConfig } from "@/config/pages/services.config";
import { remediesConfig } from "@/config/remedies.config";
import { servicesConfig } from "@/config/services.config";
import { getRemedies, getReviews, getServices } from "@/lib/catalog/get-catalog";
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
  ["services", servicesPageConfig],
  ["service", servicePageConfig],
  ["about", aboutPageConfig],
  ["remedies", remediesPageConfig],
  ["reviews", reviewsPageConfig],
  ["contact", contactPageConfig],
  ["privacy", legalPageConfig],
  ["terms", legalPageConfig],
  ["refund", legalPageConfig],
  ["disclaimer", legalPageConfig],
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
    for (const locale of i18nConfig.locales) {
      expect(getServices(locale).map((service) => service.slug)).toEqual([...slugs]);
    }
  });

  it("has text for every remedy in every language, each linked to a real consultation", () => {
    for (const config of remediesConfig) expect(slugs.has(config.relatedService), config.id).toBe(true);
    for (const locale of i18nConfig.locales) {
      expect(getRemedies(locale)).toHaveLength(remediesConfig.length);
    }
  });

  it("has valid reviews that only reference real consultations", () => {
    for (const review of getReviews()) {
      if (review.service) expect(slugs.has(review.service), review.id).toBe(true);
    }
  });
});
