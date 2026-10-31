import { monthName, pakshaName, tithiName } from "@/lib/astro/names";
import { localDateKey } from "@/lib/astro/time";
import { fillTemplate, formatDateTime, formatTime } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type { AstroNames, Locale, Panchang, PanchangSpan, UiDictionary } from "@/types";

type PanchangLabels = UiDictionary["tools"]["panchang"];

/** A limb's names over the day: "Shukla Panchami until 3:42 pm · Shukla Shashthi". */
export const spanText = (
  spans: PanchangSpan[],
  name: (index: number) => string,
  panchang: Panchang,
  labels: PanchangLabels,
  locale: Locale,
): string =>
  spans
    .map((span) => {
      if (!span.end) return name(span.index);
      const zone = panchang.place.timeZone;
      // Ends after midnight: show the date too.
      const time =
        localDateKey(new Date(span.end), zone) === panchang.date
          ? formatTime(span.end, locale, zone)
          : formatDateTime(span.end, locale, zone);
      return `${name(span.index)} ${fillTemplate(labels.until, { time })}`;
    })
    .join(" · ");

/** The limb in force at sunrise and, when it changes during the day, "until 3:42 pm". */
export const firstSpan = (
  spans: PanchangSpan[],
  name: (index: number) => string,
  panchang: Panchang,
  labels: PanchangLabels,
  locale: Locale,
): { name: string; until: string | null } => {
  const span = at(spans, 0);
  if (!span.end) return { name: name(span.index), until: null };
  const zone = panchang.place.timeZone;
  const time =
    localDateKey(new Date(span.end), zone) === panchang.date
      ? formatTime(span.end, locale, zone)
      : formatDateTime(span.end, locale, zone);
  return { name: name(span.index), until: fillTemplate(labels.until, { time }) };
};

/** The five limbs and calendar facts as label/value pairs. */
export const panchangFacts = (panchang: Panchang, names: AstroNames, labels: PanchangLabels, locale: Locale) => {
  const firstTithi = at(panchang.tithis, 0).index;
  const month = monthName(panchang.month, panchang.adhika, names);
  const purnimanta = monthName(panchang.purnimantaMonth, panchang.adhika, names);
  return {
    limbs: [
      { label: labels.tithi, value: spanText(panchang.tithis, (i) => tithiName(i, names), panchang, labels, locale) },
      {
        label: labels.nakshatra,
        value: spanText(panchang.nakshatras, (i) => at(names.nakshatras, i), panchang, labels, locale),
      },
      { label: labels.yoga, value: spanText(panchang.yogas, (i) => at(names.yogas, i), panchang, labels, locale) },
      {
        label: labels.karana,
        value: spanText(panchang.karanas, (i) => at(names.karanas, i), panchang, labels, locale),
      },
      { label: labels.vara, value: at(names.weekdays, panchang.vara) },
    ],
    calendar: [
      { label: labels.paksha, value: pakshaName(firstTithi, names) },
      {
        label: labels.month,
        value: month === purnimanta ? month : `${month} (${labels.amanta}) · ${purnimanta} (${labels.purnimanta})`,
      },
      {
        label: labels.samvat,
        value: `${fillTemplate(labels.shaka, { year: panchang.shakaYear })} · ${fillTemplate(labels.vikram, { year: panchang.vikramYear })}`,
      },
      { label: labels.sunSign, value: at(names.rashis, panchang.sunRashi).name },
      { label: labels.moonSign, value: at(names.rashis, panchang.moonRashi).name },
    ],
    sky: [
      { label: labels.sunrise, value: formatTime(panchang.sunrise, locale, panchang.place.timeZone) },
      { label: labels.sunset, value: formatTime(panchang.sunset, locale, panchang.place.timeZone) },
      {
        label: labels.moonrise,
        value: panchang.moonrise ? formatTime(panchang.moonrise, locale, panchang.place.timeZone) : labels.none,
      },
      {
        label: labels.moonset,
        value: panchang.moonset ? formatTime(panchang.moonset, locale, panchang.place.timeZone) : labels.none,
      },
    ],
  };
};

/** The daytime periods, good first, as label + "6:12 am – 7:40 am". */
export const periods = (panchang: Panchang, labels: PanchangLabels, locale: Locale) => {
  const range = ({ start, end }: { start: string; end: string }) =>
    `${formatTime(start, locale, panchang.place.timeZone)} – ${formatTime(end, locale, panchang.place.timeZone)}`;
  return [
    { key: "abhijit", label: labels.abhijit, range: range(panchang.abhijit), good: true, span: panchang.abhijit },
    { key: "rahuKaal", label: labels.rahuKaal, range: range(panchang.rahuKaal), good: false, span: panchang.rahuKaal },
    {
      key: "yamaganda",
      label: labels.yamaganda,
      range: range(panchang.yamaganda),
      good: false,
      span: panchang.yamaganda,
    },
    { key: "gulika", label: labels.gulika, range: range(panchang.gulika), good: false, span: panchang.gulika },
  ] as const;
};
