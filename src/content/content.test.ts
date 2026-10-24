import { describe, expect, it } from "vitest";
import { getSectionDefinition } from "@/components/section/registry";
import { i18nConfig } from "@/config/i18n.config";
import { homePageConfig } from "@/config/pages/home.config";
import { getPageContent } from "@/lib/content/get-page-content";
import { getDictionary } from "@/lib/i18n/dictionary";

/** Every key path in a JSON object, e.g. ["brand.name", "nav.home", …]. */
const keyPaths = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

describe("content files", () => {
  it("has the same interface labels in every language", async () => {
    const english = keyPaths(await getDictionary("en")).sort();
    for (const locale of i18nConfig.locales) {
      expect(keyPaths(await getDictionary(locale)).sort(), `ui.json (${locale})`).toEqual(english);
    }
  });

  it("has valid home page content for every section in every language", async () => {
    for (const locale of i18nConfig.locales) {
      const { sections } = await getPageContent("home", locale);
      for (const section of homePageConfig.sections) {
        const result = getSectionDefinition(section.type).schema.safeParse(sections[section.id]);
        expect(result.success, `home.json (${locale}) → ${section.id}`).toBe(true);
      }
    }
  });
});
