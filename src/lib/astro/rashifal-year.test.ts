import { describe, expect, it } from "vitest";
import { i18nConfig } from "@/config/i18n.config";
import { rashiSlugs } from "@/config/horoscope.config";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import { composeYear, generateRashifalYear, rashifalYearSky } from "./rashifal-year";
import { rashifalWords } from "./rashifal-words";

/**
 * A year's Rashifal (docs/astro-engine/SKILL.md → Rashifal → The year).
 * 2027's slow transits (Lahiri, mean node), as published in Indian
 * panchangs: Jupiter back into Kark late January (retrograde), into Simha
 * late June and Kanya late November; Saturn into Mesh early June and back
 * into Meen in October; Rahu in Makar and Ketu in Kark all year.
 */

const options = { timeZone: "Asia/Kolkata", nodeType: "mean" } as const;
const sky = rashifalYearSky(2027, options.timeZone, options.nodeType);
const stays = (graha: string) => sky.stays.filter((stay) => stay.graha === graha).map(({ rashi, start, end }) => ({ rashi, start, end }));
const near = (date: string | undefined, expected: string, days = 2) =>
  expect(Math.abs(Date.parse(date ?? "") - Date.parse(expected)) / 86_400_000).toBeLessThanOrEqual(days);

describe("2027's sky", () => {
  it("follows Jupiter through Simha, Kark, Simha and Kanya", () => {
    const jupiter = stays("jupiter");
    expect(jupiter.map((stay) => stay.rashi)).toEqual([4, 3, 4, 5]);
    expect(jupiter[0]?.start).toBe("2027-01-01");
    near(jupiter[1]?.start, "2027-01-25");
    near(jupiter[2]?.start, "2027-06-26");
    near(jupiter[3]?.start, "2027-11-27");
    expect(jupiter.at(-1)?.end).toBe("2027-12-31");
  });

  it("follows Saturn from Meen into Mesh and back, and Rahu in Makar all year", () => {
    const saturn = stays("saturn");
    expect(saturn.map((stay) => stay.rashi)).toEqual([11, 0, 11]);
    near(saturn[1]?.start, "2027-06-03");
    near(saturn[2]?.start, "2027-10-20");
    expect(stays("rahu")).toEqual([{ rashi: 9, start: "2027-01-01", end: "2027-12-31" }]);
  });

  it("finds Jupiter's and Saturn's stations, and each month's signs", () => {
    expect(sky.stations.map((event) => `${event.graha}:${event.kind}`)).toEqual([
      "jupiter:direct",
      "saturn:retrograde",
      "saturn:direct",
    ]);
    near(sky.stations[0]?.date, "2027-04-13");
    expect(sky.months).toHaveLength(12);
    expect(sky.months[0]?.month).toBe("2027-01");
    // On 15 January the Sun has just entered Makar (Makar Sankranti, 14 January).
    expect(sky.months[0]?.sun).toBe(9);
  });
});

describe("a rashi's year", () => {
  it.each(i18nConfig.locales)("is complete in %s for every rashi", async (locale) => {
    const words = rashifalWords(locale, await getAstroNames(locale), await getRashifalTemplates(locale));
    const years = generateRashifalYear(2027, words, options);
    expect(years).toHaveLength(12);
    for (const year of years) {
      expect(year.stays.map((stay) => stay.graha)).toEqual(["jupiter", "jupiter", "jupiter", "jupiter", "saturn", "saturn", "saturn", "rahu"]);
      for (const text of [...year.stays.map((stay) => stay.text), ...year.stations, ...Object.values(year.areas).map((area) => area.text)]) {
        expect(text).not.toMatch(/\{\w+\}/);
      }
      expect(year.bestMonths).toHaveLength(3);
      expect(year.carefulMonths.length).toBeLessThanOrEqual(2);
      for (const month of year.carefulMonths) expect(year.bestMonths).not.toContain(month);
      for (const area of Object.values(year.areas)) expect(area.score).toBeGreaterThanOrEqual(2);
    }
  });

  it("knows Sade Sati, Kantaka and Ashtama Shani with their dates", async () => {
    const words = rashifalWords("en", await getAstroNames("en"), await getRashifalTemplates("en"));
    const of = (slug: string) => composeYear(sky, rashiSlugs.indexOf(slug as (typeof rashiSlugs)[number]), words).saturnPhases;
    // Meen: Saturn in its own sign (peak), then in Mesh (setting), then back (peak): Sade Sati all year.
    expect(of("meen").map((phase) => phase.phase)).toEqual(["peak", "setting", "peak"]);
    // Mesh: Saturn in the 12th (rising), in Mesh (peak), back in the 12th.
    expect(of("mesh").map((phase) => phase.phase)).toEqual(["rising", "peak", "rising"]);
    // Kumbh: the last phase until June, free from June to October, then again.
    expect(of("kumbh").map((phase) => phase.phase)).toEqual(["setting", "setting"]);
    // Dhanu: Saturn in the 4th (Kantaka) except June to October.
    expect(of("dhanu").map((phase) => phase.phase)).toEqual(["kantaka", "kantaka"]);
    // Simha: Ashtama Shani (Meen is its 8th) until June and from October; Kanya: Ashtama while Saturn is in Mesh.
    expect(of("simha").map((phase) => phase.phase)).toEqual(["ashtama", "ashtama"]);
    expect(of("kanya").map((phase) => phase.phase)).toEqual(["ashtama"]);
    // Vrishabh: Sade Sati begins when Saturn enters Mesh, its 12th.
    expect(of("vrishabh").map((phase) => phase.phase)).toEqual(["rising"]);
    // Kark: Saturn in the 9th and 10th: none.
    expect(of("kark")).toEqual([]);
  });

  // The pages move on by themselves each year (this year and the next, `rashifal-years.ts`), so any year must work.
  it("works for any year: every day of it covered, every text filled, every date inside it", async () => {
    for (const locale of i18nConfig.locales) {
      const words = rashifalWords(locale, await getAstroNames(locale), await getRashifalTemplates(locale));
      for (let year = 2026; year <= 2035; year += locale === "en" ? 1 : 3) {
        const first = `${year}-01-01`;
        const last = `${year}-12-31`;
        const inside = (date: string) => date >= first && date <= last;
        for (const reading of generateRashifalYear(year, words, options)) {
          for (const graha of ["jupiter", "saturn", "rahu"] as const) {
            const own = reading.stays.filter((stay) => stay.graha === graha);
            expect(own[0]?.start, `${year} ${graha}`).toBe(first);
            expect(own.at(-1)?.end, `${year} ${graha}`).toBe(last);
            // Each stay starts the day after the one before ends: no gaps, no overlaps.
            for (const [index, stay] of own.slice(1).entries()) {
              expect(Date.parse(stay.start) - Date.parse(own[index]!.end), `${year} ${graha}`).toBe(86_400_000);
            }
          }
          for (const text of [...reading.stays.map((stay) => stay.text), ...reading.stations, ...Object.values(reading.areas).map((area) => area.text)]) {
            expect(text, `${locale} ${year}`).not.toMatch(/\{\w+\}/);
          }
          for (const phase of reading.saturnPhases) expect(inside(phase.start) && inside(phase.end), `${year}`).toBe(true);
          expect(reading.bestMonths).toHaveLength(3);
          for (const month of [...reading.bestMonths, ...reading.carefulMonths]) expect(month.startsWith(`${year}-`), `${year} ${month}`).toBe(true);
        }
      }
    }
  });

  it("follows Saturn into Mesh for good in February 2028", () => {
    const saturn = rashifalYearSky(2028, options.timeZone, options.nodeType).stays.filter((stay) => stay.graha === "saturn");
    expect(saturn.map((stay) => stay.rashi)).toEqual([11, 0]);
    near(saturn[1]?.start, "2028-02-23", 3);
  });

  it("gives the same year every time (no randomness)", async () => {
    const words = rashifalWords("hi", await getAstroNames("hi"), await getRashifalTemplates("hi"));
    expect(generateRashifalYear(2027, words, options)).toEqual(generateRashifalYear(2027, words, options));
  });
});
