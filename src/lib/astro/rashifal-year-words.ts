import type { RashifalYearContent } from "@/components/section/rashifal-year/rashifal-year.schema";
import { fillTemplate, formatDayMonth, formatList, formatMonthName } from "@/lib/format";
import type { AstroNames, Locale, RashifalYearReading, YearStay } from "@/types";
import { at } from "@/lib/utils/at";
import type { RashiNames } from "./rashifal-faq";
import { pick } from "./rashifal";

/**
 * Words of a rashi's year page from its reading (docs/seo/SKILL.md →
 * Rashifal 2027): the overview, a stay's dates, the months and the questions.
 * Shared by the page and its structured data, so they always say the same.
 */

/** The placeholders every sentence may use. */
export const yearValues = (names: RashiNames, year: number) => ({ ...names, year });

/** The overview for the year's tone (a variant picked per rashi, the same every build). */
export const yearOverview = (content: RashifalYearContent, names: RashiNames, reading: RashifalYearReading): string =>
  fillTemplate(pick(content.overview[reading.tone], `overview:${reading.year}:${reading.rashi}`), yearValues(names, reading.year));

/** "1 January – 24 January" for a stretch inside the year. */
export const yearDates = (content: RashifalYearContent, stretch: Pick<YearStay, "start" | "end">, locale: Locale): string =>
  fillTemplate(content.planets.dates, { from: formatDayMonth(stretch.start, locale), to: formatDayMonth(stretch.end, locale) });

/** "March, May and July". */
export const yearMonths = (months: string[], locale: Locale): string => formatList(months.map((month) => formatMonthName(month, locale)), locale);

/** Saturn's hard stretches as one sentence, or the "none" line. */
export const saturnSummary = (content: RashifalYearContent, names: RashiNames, reading: RashifalYearReading, locale: Locale): string => {
  if (reading.saturnPhases.length === 0) return fillTemplate(content.saturn.none, yearValues(names, reading.year));
  return reading.saturnPhases
    .map((phase) =>
      fillTemplate(content.faq.phase, {
        phase: content.saturn.phases[phase.phase],
        from: formatDayMonth(phase.start, locale),
        to: formatDayMonth(phase.end, locale),
      }),
    )
    .join("; ");
};

/** The questions under the year, answered from the reading. */
export const yearFaq = (
  content: RashifalYearContent,
  names: RashiNames,
  reading: RashifalYearReading,
  astroNames: AstroNames,
  locale: Locale,
): { question: string; answer: string }[] => {
  const values = yearValues(names, reading.year);
  const fill = (text: string) => fillTemplate(text, values);
  const months = [
    fillTemplate(content.faq.monthsBest, { months: yearMonths(reading.bestMonths, locale) }),
    reading.carefulMonths.length > 0 ? fillTemplate(content.faq.monthsCareful, { months: yearMonths(reading.carefulMonths, locale) }) : null,
  ].filter(Boolean);
  const jupiter = reading.stays
    .filter((stay) => stay.graha === "jupiter")
    .map((stay) =>
      fillTemplate(content.faq.jupiterStay, {
        sign: at(astroNames.rashis, stay.rashi).name,
        from: formatDayMonth(stay.start, locale),
        to: formatDayMonth(stay.end, locale),
      }),
    );
  return [
    { question: fill(content.faq.year), answer: yearOverview(content, names, reading) },
    { question: fill(content.faq.sadeSati), answer: saturnSummary(content, names, reading, locale) },
    { question: fill(content.faq.months), answer: months.join(" ") },
    {
      question: fill(content.faq.jupiter),
      answer: fillTemplate(content.faq.jupiterAnswer, { year: reading.year, list: formatList(jupiter, locale) }),
    },
  ];
};
