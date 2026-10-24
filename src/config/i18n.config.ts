import type { I18nConfig, Locale } from "@/types";

/**
 * Languages the site is published in. Adding a language means adding it here,
 * to the `Locale` type, and a matching folder in `src/content/`.
 * See `docs/i18n/SKILL.md`.
 */
export const i18nConfig = {
  locales: ["en", "hi", "mr"],
  defaultLocale: "en",
  storageKey: "vl-locale",
  settings: {
    en: { label: "English", shortLabel: "EN", intl: "en-IN", ogLocale: "en_IN" },
    hi: { label: "हिंदी", shortLabel: "हिं", intl: "hi-IN", ogLocale: "hi_IN" },
    mr: { label: "मराठी", shortLabel: "मरा", intl: "mr-IN", ogLocale: "mr_IN" },
  },
} as const satisfies I18nConfig;

/** True when `value` is one of the site's languages (narrows `string` to `Locale`). */
export const isLocale = (value: string): value is Locale =>
  (i18nConfig.locales as readonly string[]).includes(value);
