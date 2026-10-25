import { describe, expect, it } from "vitest";
import { at } from "@/lib/utils/at";
import { i18nConfig } from "@/config/i18n.config";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import { composeReading, generateRashifal, periodRange, rashifalSky } from "./rashifal";
import { rashifalWords } from "./rashifal-words";

const options = { timeZone: "Asia/Kolkata", nodeType: "mean" } as const;

describe("Rashifal periods", () => {
  it("covers a day, tomorrow, a Monday–Sunday week and a calendar month", () => {
    expect(periodRange("today", "2026-10-25")).toEqual({ key: "2026-10-25", start: "2026-10-25", end: "2026-10-25" });
    expect(periodRange("tomorrow", "2026-10-31").key).toBe("2026-11-01");
    expect(periodRange("weekly", "2026-10-25")).toEqual({ key: "2026-10-19", start: "2026-10-19", end: "2026-10-25" });
    expect(periodRange("monthly", "2028-02-10")).toEqual({ key: "2028-02", start: "2028-02-01", end: "2028-02-29" });
  });
});

describe("Rashifal generator", () => {
  it("finds the Sun's monthly sign change (Tula Sankranti, mid-October 2026)", () => {
    const sky = rashifalSky("monthly", "2026-10-25", options.timeZone, options.nodeType);
    const sankranti = sky.events.find((event) => event.graha === "sun" && event.kind === "ingress");
    expect(sankranti?.rashi).toBe(6);
    expect(sankranti?.date).toMatch(/^2026-10-1[6-8]$/);
  });

  it.each(i18nConfig.locales)("writes complete, repeatable readings in %s", async (locale) => {
    const words = rashifalWords(locale, await getAstroNames(locale), await getRashifalTemplates(locale));
    for (const period of ["today", "tomorrow", "weekly", "monthly"] as const) {
      const readings = generateRashifal(period, "2026-10-25", words, options);
      expect(readings).toHaveLength(12);
      for (const reading of readings) {
        expect(reading.paragraphs.length).toBeGreaterThanOrEqual(3);
        // Every placeholder was filled.
        for (const text of [...reading.paragraphs, ...Object.values(reading.areas).map((area) => area.text)]) {
          expect(text).not.toMatch(/\{\w+\}/);
        }
        for (const area of Object.values(reading.areas)) expect(area.score).toBeGreaterThanOrEqual(1);
      }
    }
    // Same day, same words: tomorrow's reading equals the next day's "today".
    const tomorrow = at(generateRashifal("tomorrow", "2026-10-25", words, options), 3);
    const nextToday = composeReading(rashifalSky("today", "2026-10-26", options.timeZone, options.nodeType), 3, words);
    expect(tomorrow.paragraphs).toEqual(nextToday.paragraphs);
  });
});
