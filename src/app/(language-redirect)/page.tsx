import { Logo } from "@/components/common/logo/Logo";
import { i18nConfig } from "@/config/i18n.config";

/**
 * Shown only for an instant (or when JavaScript and meta refresh are both off):
 * a plain language picker.
 */
export default function LanguageRedirectPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-6 text-center">
      <Logo variant="full" title="Vidhilikhit by Nakshatra Astrology" className="h-32 w-auto" />
      <ul className="flex flex-wrap justify-center gap-3">
        {i18nConfig.locales.map((locale) => (
          <li key={locale}>
            <a
              href={`/${locale}/`}
              hrefLang={locale}
              lang={locale}
              className="inline-flex h-11 items-center rounded-full border border-border px-5 text-fg transition-colors hover:bg-subtle"
            >
              {i18nConfig.settings[locale].label}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
