import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRedirects, isRashifalYear, istYear, rashifalYears, rashifalYearsAt, retiredRashifalYearsAt, yearRedirects } from "./rashifal-years";

/** Which years have Rashifal pages, and where retired years go (docs/seo/SKILL.md → Rashifal of the year). */

const at = (iso: string) => Date.parse(iso);

describe("Rashifal years", () => {
  it("are this year in India and the next, moving on at Indian midnight on 1 January", () => {
    expect(rashifalYearsAt(at("2026-12-18T06:00:00Z"))).toEqual([2026, 2027]);
    // 23:59 IST on 31 December is still 2026; 00:00 IST on 1 January (18:30 UTC) is 2027.
    expect(istYear(at("2026-12-31T18:29:00Z"))).toBe(2026);
    expect(rashifalYearsAt(at("2026-12-31T18:30:00Z"))).toEqual([2027, 2028]);
    expect(rashifalYearsAt(at("2028-03-01T00:00:00Z"))).toEqual([2028, 2029]);
  });

  it("are this build's, and only they are year pages", () => {
    expect(rashifalYears).toEqual(rashifalYearsAt(Date.now()));
    expect(isRashifalYear(String(rashifalYears[0]))).toBe(true);
    expect(isRashifalYear(String(rashifalYears[1]))).toBe(true);
    expect(isRashifalYear(String(rashifalYears[1]! + 1))).toBe(false);
    expect(isRashifalYear("today")).toBe(false);
  });

  it("send a retired year's pages to the same rashi this year, in any language", () => {
    expect(retiredRashifalYearsAt(at("2026-12-18T06:00:00Z"))).toEqual([]);
    expect(yearRedirects(at("2026-12-18T06:00:00Z"))).toEqual([]);
    expect(retiredRashifalYearsAt(at("2028-06-01T00:00:00Z"))).toEqual([2026, 2027]);
    expect(yearRedirects(at("2027-06-01T00:00:00Z"))).toEqual([
      "/:lang/horoscope/2026/:rashi/  /:lang/horoscope/2027/:rashi/  301",
      "/:lang/horoscope/2026/:rashi  /:lang/horoscope/2027/:rashi/  301",
    ]);
    // Never a redirect chain: every retired year points straight at this year.
    for (const line of yearRedirects(at("2030-06-01T00:00:00Z"))) expect(line).toMatch(/\/horoscope\/2030\/:rashi\/ {2}301$/);
  });

  it("are added after the hand-written redirects, which stay first and unchanged", () => {
    const fixed = readFileSync(join(process.cwd(), "src/config/redirects.txt"), "utf8");
    expect(buildRedirects(fixed, at("2026-12-18T06:00:00Z"))).toBe(fixed);
    const file = buildRedirects(fixed, at("2028-01-05T00:00:00Z"));
    expect(file.startsWith(fixed.trimEnd())).toBe(true);
    expect(file).toContain("/:lang/horoscope/2027/:rashi/  /:lang/horoscope/2028/:rashi/  301");
    expect(file.endsWith("301\n")).toBe(true);
  });
});
