import { istDay } from "@/lib/seo/fresh-pages";

/**
 * Which years have their own Rashifal pages (`/horoscope/<year>/<rashi>/`,
 * docs/seo/SKILL.md → Rashifal of the year): the year in India and the next,
 * worked out when the site is built. The daily rebuild (00:05 IST) moves them
 * on by itself on 1 January: 2026 + 2027, then 2027 + 2028, and so on. A year
 * that drops out redirects to the same rashi's page of the current year
 * (`yearRedirects`, served as part of `/_redirects`).
 */

/** The first year that had pages; older years never existed, so nothing redirects them. */
export const FIRST_RASHIFAL_YEAR = 2026;

/** The year in India at an instant. */
export const istYear = (instant: number): number => Number(istDay(instant).slice(0, 4));

/** This year and the next, at an instant. */
export const rashifalYearsAt = (instant: number): [number, number] => {
  const year = istYear(instant);
  return [year, year + 1];
};

/** Years that had pages and no longer do, oldest first. */
export const retiredRashifalYearsAt = (instant: number): number[] => {
  const year = istYear(instant);
  return Array.from({ length: Math.max(0, year - FIRST_RASHIFAL_YEAR) }, (_, index) => FIRST_RASHIFAL_YEAR + index);
};

/** The `_redirects` lines sending each retired year's pages (any language and rashi, with or without the last slash) to this year's, for good (301). */
export const yearRedirects = (instant: number): string[] => {
  const [current] = rashifalYearsAt(instant);
  return retiredRashifalYearsAt(instant).flatMap((year) => [
    `/:lang/horoscope/${year}/:rashi/  /:lang/horoscope/${current}/:rashi/  301`,
    `/:lang/horoscope/${year}/:rashi  /:lang/horoscope/${current}/:rashi/  301`,
  ]);
};

/** The whole `_redirects` file: the hand-written lines (`src/config/redirects.txt`), then the retired years'. */
export const buildRedirects = (fixed: string, instant: number): string => {
  const years = yearRedirects(instant);
  if (years.length === 0) return fixed;
  return `${fixed.trimEnd()}\n\n# Rashifal years that dropped out → the same rashi's page this year (added at build).\n${years.join("\n")}\n`;
};

/** This build's years (fixed for the whole build, so every page agrees). */
export const rashifalYears: readonly number[] = rashifalYearsAt(Date.now());

/** Whether a `[period]` segment is one of this build's years. */
export const isRashifalYear = (segment: string): boolean => rashifalYears.some((year) => String(year) === segment);
