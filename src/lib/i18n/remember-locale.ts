import { i18nConfig } from "@/config/i18n.config";
import type { Locale } from "@/types";

/** Remembers the visitor's language so `/` sends them straight to it next time. */
export const rememberLocale = (locale: Locale): void => {
  try {
    window.localStorage.setItem(i18nConfig.storageKey, locale);
  } catch {
    // Storage can be blocked (private mode); switching still works without it.
  }
};
