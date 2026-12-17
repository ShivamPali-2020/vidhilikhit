import { i18nConfig } from "@/config/i18n.config";
import type { Locale } from "@/types";

/**
 * `4999` → `"₹4,999"`, grouped the Indian way. Western digits in every language
 * (Marathi would otherwise default to Devanagari digits), so prices read the
 * same everywhere.
 */
export const formatInr = (amount: number, locale: Locale): string =>
  new Intl.NumberFormat(i18nConfig.settings[locale].intl, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    numberingSystem: "latn",
  }).format(amount);

/**
 * Fills `{name}` placeholders in a content string:
 * `fillTemplate("{minutes} min", { minutes: 25 })` → `"25 min"`.
 * Unknown placeholders are left as they are so mistakes stay visible.
 */
export const fillTemplate = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );

/** `"2026-10-25"` → "25 October 2026" in the page's language. */
export const formatDate = (isoDate: string, locale: Locale): string =>
  new Intl.DateTimeFormat(i18nConfig.settings[locale].intl, {
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${isoDate}T12:00:00+05:30`));

const intl = (locale: Locale): string => i18nConfig.settings[locale].intl;

/** `"2026-10-27"` → "Tue, 27 Oct" in the page's language (a local date, so no time zone shift). */
export const formatShortDate = (isoDate: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T12:00:00Z`));

/** `"2026-10-27"` → "27 October" (no weekday: Hindi "शनि" for Saturday would read as Saturn). */
export const formatDayMonth = (isoDate: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), {
    day: "numeric",
    month: "long",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T12:00:00Z`));

/** `"2026-10"` or a full date → "October 2026". */
export const formatMonthYear = (isoDate: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), {
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${isoDate.slice(0, 7)}-15T12:00:00Z`));

/** `"2027-03"` → "March" (the month's name only, in the page's language). */
export const formatMonthName = (month: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), { month: "long", timeZone: "UTC" }).format(new Date(`${month.slice(0, 7)}-15T12:00:00Z`));

/** `"1990-05-12"` → "12 May 1990" (a local date, no time zone shift). */
export const formatLongDate = (isoDate: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T12:00:00Z`));

/** An instant → "6:12 am" on the clock of `timeZone` (the place being described). */
export const formatTime = (instant: string | Date, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(intl(locale), {
    hour: "numeric",
    minute: "2-digit",
    numberingSystem: "latn",
    timeZone,
  }).format(new Date(instant));

/** An instant → "27 Oct, 6:12 am" on the clock of `timeZone`. */
export const formatDateTime = (instant: string | Date, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(intl(locale), {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    numberingSystem: "latn",
    timeZone,
  }).format(new Date(instant));

/** An instant → "Tue, 3 Nov, 10:00 am" on the clock of `timeZone` (lists where the weekday matters). */
export const formatWeekdayDateTime = (instant: string | Date, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(intl(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    numberingSystem: "latn",
    timeZone,
  }).format(new Date(instant));

/** An instant → "Oct 2031" style month and year (dasha dates). */
export const formatMonthYearOf = (instant: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intl(locale), {
    month: "short",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "Asia/Kolkata",
  }).format(new Date(instant));

/** ["Mon", "Tue", "Fri"] → "Mon, Tue and Fri" in the page's language. */
export const formatList = (items: string[], locale: Locale): string =>
  new Intl.ListFormat(intl(locale), { type: "conjunction" }).format(items);

/** The dates a horoscope covers: "Sunday, 25 October 2026", "19 Oct – 25 Oct" or "October 2026". */
export const formatPeriod = (
  period: "today" | "tomorrow" | "weekly" | "monthly",
  start: string,
  end: string,
  locale: Locale,
): string => {
  if (period === "monthly") return formatMonthYear(start, locale);
  if (period === "weekly") return `${formatShortDate(start, locale)} – ${formatShortDate(end, locale)}`;
  return new Intl.DateTimeFormat(intl(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(new Date(`${start}T12:00:00Z`));
};

/**
 * A Rashifal period's dates for titles and headings, with the year and Western
 * digits: "17 December 2026", "14–20 December 2026", "December 2026". The comma
 * Marathi puts before the year ("17 डिसेंबर, 2026") is dropped, as people write it.
 */
export const formatPeriodTitle = (
  period: "today" | "tomorrow" | "weekly" | "monthly",
  start: string,
  end: string,
  locale: Locale,
): string => {
  if (period === "monthly") return formatMonthYear(start, locale);
  const format = new Intl.DateTimeFormat(intl(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    numberingSystem: "latn",
    timeZone: "UTC",
  });
  const day = (date: string) => new Date(`${date}T12:00:00Z`);
  const text = period === "weekly" ? format.formatRange(day(start), day(end)) : format.format(day(start));
  return text.replace(/,\s(?=\d{4})/g, " ");
};

/**
 * A 24-hour birth time `"20:30"` → `"8:30 PM"`, with the AM/PM words of the
 * page language, so a wrong AM/PM in the form is easy to spot in the result.
 */
export const formatClockTime = (time: string, period: { am: string; pm: string }): string => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? period.am : period.pm}`;
};

/** `109950` paise → "₹1,099.50"; whole rupees show no decimals ("₹2,199"). */
export const formatPaise = (paise: number, locale: Locale): string =>
  new Intl.NumberFormat(intl(locale), {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    numberingSystem: "latn",
  }).format(paise / 100);

/** An instant → "Tuesday, 3 November 2026 at 10:00 am" on the clock of `timeZone`. */
export const formatFullDateTime = (instant: string | Date, locale: Locale, timeZone: string): string =>
  new Intl.DateTimeFormat(intl(locale), { dateStyle: "full", timeStyle: "short", numberingSystem: "latn", timeZone }).format(
    new Date(instant),
  );

/** `"2026-11-03"` → the parts of a date chip: { weekday: "Tue", day: "3", month: "Nov" }. */
export const formatDayParts = (isoDate: string, locale: Locale): { weekday: string; day: string; month: string } => {
  const parts = new Intl.DateTimeFormat(intl(locale), {
    weekday: "short",
    day: "numeric",
    month: "short",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).formatToParts(new Date(`${isoDate}T12:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return { weekday: part("weekday"), day: part("day"), month: part("month") };
};
