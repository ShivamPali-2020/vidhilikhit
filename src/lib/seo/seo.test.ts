import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rashifalDetailSchema } from "@/components/section/rashifal-detail/rashifal-detail.schema";
import { rashifalYearSchema } from "@/components/section/rashifal-year/rashifal-year.schema";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { i18nConfig } from "@/config/i18n.config";
import { seoConfig } from "@/config/seo.config";
import { rashifalFaq, rashifalValues, type RashiNames } from "@/lib/astro/rashifal-faq";
import { periodRange } from "@/lib/astro/rashifal-periods";
import { buildRashifalYear } from "@/lib/astro/rashifal-year-build";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { saturnSummary, yearFaq, yearOverview, yearValues } from "@/lib/astro/rashifal-year-words";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";
import { formatDuration } from "@/lib/booking";
import { getSingleServices } from "@/lib/catalog/get-catalog";
import { DESCRIPTION_MAX, extendDescription } from "./metadata";
import { dailyRebuildDue, freshLastModified, freshUrls, istDay, sitemapUrls } from "./fresh-pages";

/** SEO rules with logic (docs/seo/SKILL.md): fresh pages, Rashifal titles and questions, IndexNow's key. */

const TODAY = "2026-12-17";

const wordsFor = async (locale: Locale) => {
  const [page, names, latin] = await Promise.all([getPageContent("horoscopeRashi", locale), getAstroNames(locale), getAstroNames("en")]);
  const content = rashifalDetailSchema.parse(page.sections.reading);
  const namesOf = (rashi: number): RashiNames => ({
    rashi: names.rashis[rashi]!.name,
    latin: latin.rashis[rashi]!.name,
    western: names.rashis[rashi]!.western,
  });
  return { content, namesOf };
};

const titleOf = async (locale: Locale, period: RashifalPeriod, rashi: number) => {
  const { content, namesOf } = await wordsFor(locale);
  const range = periodRange(period, TODAY);
  return fillTemplate(content.metaTitles[period], rashifalValues(namesOf(rashi), { period, ...range }, locale));
};

describe("Rashifal titles", () => {
  const TULA = rashiSlugs.indexOf("tula");

  it("match how people search: Latin letters, the language's words and the date", async () => {
    expect(await titleOf("mr", "today", TULA)).toBe("Tula Rashi Today in Marathi | आजचे तूळ राशी भविष्य, 17 डिसेंबर 2026");
    expect(await titleOf("hi", "today", TULA)).toBe("Aaj Ka Tula Rashifal | आज का तुला राशिफल, 17 दिसंबर 2026 (Libra)");
    expect(await titleOf("en", "today", TULA)).toBe("Tula Rashi Today: Libra Horoscope for 17 December 2026");
    expect(await titleOf("en", "tomorrow", TULA)).toBe("Tula Rashi Tomorrow: Libra Horoscope for 18 December 2026");
    expect(await titleOf("hi", "weekly", TULA)).toBe("Tula Saptahik Rashifal | तुला साप्ताहिक राशिफल, 14–20 दिसंबर 2026 (Libra)");
    expect(await titleOf("mr", "monthly", TULA)).toBe("Tula Rashi This Month in Marathi | तूळ मासिक राशी भविष्य, डिसेंबर 2026");
  });

  it("leave no placeholder unfilled, in any language, period or rashi", async () => {
    for (const locale of i18nConfig.locales) {
      const { content, namesOf } = await wordsFor(locale);
      for (const period of rashifalPeriods) {
        for (const rashi of rashiSlugs.keys()) {
          const values = rashifalValues(namesOf(rashi), { period, ...periodRange(period, TODAY) }, locale);
          for (const text of [content.metaTitles[period], content.metaDescriptions[period], content.lead[period], content.subtitle]) {
            expect(fillTemplate(text, values), `${locale} ${period} ${rashi}`).not.toMatch(/[{}]/);
          }
          // Bing asks for 150–160 characters; a week across two months or years runs a little longer.
          expect(fillTemplate(content.metaDescriptions[period], values).length, `${locale} ${period} ${rashi}`).toBeGreaterThanOrEqual(140);
          expect(fillTemplate(content.metaDescriptions[period], values).length, `${locale} ${period} ${rashi}`).toBeLessThanOrEqual(160);
          const yearEnd = rashifalValues(namesOf(rashi), { period, ...periodRange(period, "2026-12-30") }, locale);
          expect(fillTemplate(content.metaDescriptions[period], yearEnd).length, `${locale} ${period} ${rashi} year end`).toBeLessThanOrEqual(175);
        }
      }
    }
  });
});

describe("Rashifal questions", () => {
  const reading: RashifalReading = {
    rashi: 6,
    period: "today",
    key: TODAY,
    start: TODAY,
    end: TODAY,
    paragraphs: ["A productive day."],
    areas: {
      love: { score: 4, text: "Warm." },
      career: { score: 5, text: "Aim high." },
      health: { score: 5, text: "Strong." },
      money: { score: 3, text: "Plan." },
    },
    luckyColor: "pink",
    luckyNumber: 3,
  };

  it("are answered from the reading itself, in each language", async () => {
    for (const locale of i18nConfig.locales) {
      const { content, namesOf } = await wordsFor(locale);
      const labels = (await getDictionary(locale)).horoscope;
      const faq = rashifalFaq(content, namesOf(6), reading, labels, locale);
      expect(faq).toHaveLength(4);
      expect(faq[0]?.answer).toContain(labels.colors.pink);
      expect(faq[0]?.answer).toContain("3");
      expect(faq[1]?.answer).toContain("Aim high.");
      for (const item of faq) expect(`${item.question} ${item.answer}`, locale).not.toMatch(/[{}]/);
    }
    const en = await wordsFor("en");
    expect(rashifalFaq(en.content, en.namesOf(6), reading, (await getDictionary("en")).horoscope, "en")[0]).toEqual({
      question: "What is Tula rashi's lucky colour and number today?",
      answer: "The lucky colour is Pink and the lucky number is 3 (17 December 2026).",
    });
  });
});

describe("consultation descriptions", () => {
  it("add the session's length to the summary when it still fits in 160 characters", async () => {
    expect(extendDescription("Short summary.", "A 60 min online consultation.")).toBe("Short summary. A 60 min online consultation.");
    expect(extendDescription("x".repeat(150), "A 60 min online consultation.")).toBe("x".repeat(150));
    expect(extendDescription("Only this.", undefined)).toBe("Only this.");
    for (const locale of i18nConfig.locales) {
      const [{ meta }, dict] = await Promise.all([getPageContent("service", locale), getDictionary(locale)]);
      for (const service of getSingleServices(locale)) {
        const more = fillTemplate(meta.descriptionMore ?? "", { duration: formatDuration(service.durationMinutes, dict) });
        const description = extendDescription(service.summary, more);
        expect(description.length, `${locale} ${service.slug}`).toBeLessThanOrEqual(DESCRIPTION_MAX);
        expect(description.length, `${locale} ${service.slug}`).toBeGreaterThanOrEqual(120);
      }
    }
  });
});

describe("Rashifal of the year", () => {
  const yearWords = async (locale: Locale, year = 2027) => {
    const [page, names, latin, readings] = await Promise.all([
      getPageContent("horoscopeYear", locale),
      getAstroNames(locale),
      getAstroNames("en"),
      buildRashifalYear(year, locale),
    ]);
    const content = rashifalYearSchema.parse(page.sections.reading);
    const namesOf = (rashi: number): RashiNames => ({ rashi: names.rashis[rashi]!.name, latin: latin.rashis[rashi]!.name, western: names.rashis[rashi]!.western });
    return { content, names, namesOf, readings };
  };
  const TULA = rashiSlugs.indexOf("tula");

  it("has titles in the searched style, with the year", async () => {
    const title = async (locale: Locale) => {
      const { content, namesOf } = await yearWords(locale);
      return fillTemplate(content.metaTitle, yearValues(namesOf(TULA), 2027));
    };
    expect(await title("en")).toBe("Tula Rashi 2027: Libra Yearly Horoscope and Rashifal");
    expect(await title("mr")).toBe("Tula Rashi Bhavishya 2027 in Marathi | तूळ राशी भविष्य 2027");
    expect(await title("hi")).toContain("Tula Rashifal 2027 | तुला राशिफल 2027");
  });

  it("leaves no placeholder unfilled and answers its questions from the reading, in every language, rashi and year shown", async () => {
    for (const locale of i18nConfig.locales) for (const year of rashifalYears) {
      const { content, names, namesOf, readings } = await yearWords(locale, year);
      for (const rashi of rashiSlugs.keys()) {
        const reading = readings[rashi]!;
        const values = yearValues(namesOf(rashi), year);
        const texts = [
          fillTemplate(content.metaTitle, values),
          fillTemplate(content.metaDescription, values),
          fillTemplate(content.lead, values),
          fillTemplate(content.subtitle, values),
          yearOverview(content, namesOf(rashi), reading),
          saturnSummary(content, namesOf(rashi), reading, locale),
        ];
        for (const text of texts) expect(text, `${locale} ${rashi}`).not.toMatch(/[{}]/);
        expect(texts[1]!.length, `${locale} ${rashi}`).toBeLessThanOrEqual(200);
        const faq = yearFaq(content, namesOf(rashi), reading, names, locale);
        expect(faq).toHaveLength(4);
        for (const item of faq) expect(`${item.question} ${item.answer}`, `${locale} ${rashi}`).not.toMatch(/[{}]/);
      }
    }
  });
});

describe("fresh pages", () => {
  it("knows the Indian day and when the daily rebuild is due", () => {
    expect(istDay(Date.parse("2026-12-16T18:30:00Z"))).toBe("2026-12-17");
    expect(istDay(Date.parse("2026-12-16T18:29:00Z"))).toBe("2026-12-16");
    const at = (time: string) => Date.parse(`2026-12-17T${time}+05:30`);
    expect(dailyRebuildDue(at("00:04:00"), null)).toBe(false);
    expect(dailyRebuildDue(at("00:05:00"), null)).toBe(true);
    expect(dailyRebuildDue(at("00:05:00"), "2026-12-16T18:35:00.000Z")).toBe(false);
    expect(dailyRebuildDue(at("00:05:00"), "2026-12-16T18:00:00.000Z")).toBe(true);
  });

  it("dates the sitemap's daily, weekly and monthly pages", () => {
    expect(freshLastModified("/horoscope/today/tula/", TODAY)).toBe(TODAY);
    expect(freshLastModified("/horoscope/tomorrow/meen/", TODAY)).toBe(TODAY);
    expect(freshLastModified("/horoscope/", TODAY)).toBe(TODAY);
    expect(freshLastModified("/panchang/", TODAY)).toBe(TODAY);
    expect(freshLastModified("/horoscope/weekly/tula/", TODAY)).toBe("2026-12-14");
    expect(freshLastModified("/horoscope/weekly/tula/", "2026-12-14")).toBe("2026-12-14");
    expect(freshLastModified("/horoscope/monthly/tula/", TODAY)).toBe("2026-12-01");
    expect(freshLastModified("/kundli/", TODAY)).toBeUndefined();
    expect(freshLastModified("/", TODAY)).toBeUndefined();
  });

  it("picks the fresh URLs from a sitemap", () => {
    const xml = ["/en/", "/hi/horoscope/today/kanya/", "/en/horoscope/weekly/tula/", "/mr/panchang/"]
      .map((path) => `<url><loc>https://vidhilikhit.in${path}</loc></url>`)
      .join("");
    const urls = sitemapUrls(xml);
    expect(urls).toHaveLength(4);
    expect(freshUrls(urls, TODAY)).toEqual(["https://vidhilikhit.in/hi/horoscope/today/kanya/", "https://vidhilikhit.in/mr/panchang/"]);
    expect(freshUrls(urls, "2026-12-14")).toContain("https://vidhilikhit.in/en/horoscope/weekly/tula/");
  });
});

describe("IndexNow", () => {
  it("has its key file in public/, holding the key", () => {
    const file = join(process.cwd(), "public", `${seoConfig.indexNowKey}.txt`);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8").trim()).toBe(seoConfig.indexNowKey);
    expect(seoConfig.indexNowKey).toMatch(/^[a-f0-9]{32}$/);
  });
});
