/**
 * Language types.
 */

/** Language codes the site is published in (URL prefix: `/en/`, `/hi/`, `/mr/`). */
export type Locale = "en" | "hi" | "mr";

/** Per-language settings for one locale. */
export type LocaleSettings = {
  /** Name in its own script, shown in the language switcher (e.g. "हिंदी"). */
  label: string;
  /** Short form for tight spaces (e.g. "हिं"). */
  shortLabel: string;
  /** BCP 47 tag for `Intl` date/number formatting (e.g. "hi-IN"). */
  intl: string;
  /** Open Graph locale (e.g. "hi_IN"). */
  ogLocale: string;
};

/** Language configuration for the whole site. */
export type I18nConfig = {
  /** Languages in switcher order. */
  locales: readonly Locale[];
  /** Language used for `/` and as the search-engine default (`x-default`). */
  defaultLocale: Locale;
  /** localStorage key that remembers the visitor's chosen language. */
  storageKey: string;
  settings: Record<Locale, LocaleSettings>;
};
