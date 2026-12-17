import type { RashifalDetailContent } from "@/components/section/rashifal-detail/rashifal-detail.schema";
import { fillTemplate, formatPeriodTitle } from "@/lib/format";
import type { LifeArea, Locale, RashifalPeriod, RashifalReading, UiDictionary } from "@/types";

/** A rashi's three names for the page's words: `{rashi}` (page language), `{latin}` ("Tula"), `{western}` ("Libra"). */
export type RashiNames = { rashi: string; latin: string; western: string };

const AREAS: readonly LifeArea[] = ["love", "career", "health", "money"];

/** The words' placeholders for one reading: the names and the reading's dates. */
export const rashifalValues = (names: RashiNames, reading: Pick<RashifalReading, "period" | "start" | "end">, locale: Locale) => ({
  ...names,
  date: formatPeriodTitle(reading.period, reading.start, reading.end, locale),
});

/**
 * The questions under a reading, answered from the reading itself (lucky
 * colour and number, the four areas with their scores), how it's written and
 * whether it's personal. The page shows them and gives them to search engines
 * as `FAQPage` (docs/seo/SKILL.md → Rashifal pages).
 */
export const rashifalFaq = (
  content: Pick<RashifalDetailContent, "faq" | "basedOn" | "personal">,
  names: RashiNames,
  reading: RashifalReading,
  labels: UiDictionary["horoscope"],
  locale: Locale,
): { question: string; answer: string }[] => {
  const period: RashifalPeriod = reading.period;
  const values = rashifalValues(names, reading, locale);
  const fill = (text: string, extra: Record<string, string | number> = {}) => fillTemplate(text, { ...values, ...extra });
  const areas = AREAS.map((area) => {
    const score = fillTemplate(labels.score, { area: labels.areas[area], score: reading.areas[area].score });
    return fillTemplate(content.faq.areaAnswer, { score, text: reading.areas[area].text });
  }).join(" ");
  return [
    {
      question: fill(content.faq.lucky[period]),
      answer: fill(content.faq.luckyAnswer, { color: labels.colors[reading.luckyColor], number: reading.luckyNumber }),
    },
    { question: fill(content.faq.areas[period]), answer: areas },
    { question: fill(content.faq.method), answer: fill(content.basedOn) },
    { question: fill(content.faq.personal), answer: fill(content.faq.personalAnswer, { title: fill(content.personal.title), text: content.personal.text }) },
  ];
};
