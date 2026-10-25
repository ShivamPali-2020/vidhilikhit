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
