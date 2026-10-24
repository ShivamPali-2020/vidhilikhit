import type { Metadata } from "next";
import { Logo } from "@/components/common/logo/Logo";
import { StarField } from "@/components/common/StarField";
import { i18nConfig } from "@/config/i18n.config";
import { fontVariables } from "@/lib/fonts";
import type { Locale } from "@/types";
import "./globals.css";

export const metadata: Metadata = {
  title: "Page not found · Vidhilikhit",
  robots: { index: false },
};

/** "Page not found" in each language, so every visitor can read it. */
const MESSAGES: Record<Locale, { heading: string; link: string }> = {
  en: { heading: "This page isn't in the stars", link: "Go to the home page" },
  hi: { heading: "यह पेज नहीं मिला", link: "होम पेज पर जाएँ" },
  mr: { heading: "हे पान सापडले नाही", link: "मुख्यपृष्ठावर जा" },
};

/**
 * Applies the visitor's saved theme (the same `theme` key next-themes uses),
 * falling back to the device setting — this page has no theme provider.
 */
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

/**
 * The one 404 page for every unknown URL (served by Cloudflare as `404.html`).
 * It sits outside the language layouts, so it brings its own fonts, styles and theme.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="relative min-h-dvh bg-bg font-sans text-fg antialiased">
        <main className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-10 overflow-hidden px-6 py-16 text-center">
          <StarField className="-z-10" />
          <Logo variant="mark" className="w-24 motion-safe:animate-orbit-slow" markClassName="text-brand-gold" />
          <p className="font-display text-7xl font-semibold text-accent-ink">404</p>
          <ul className="space-y-6">
            {i18nConfig.locales.map((locale) => (
              <li key={locale} lang={locale}>
                <h1 className="font-display text-2xl text-fg md:text-3xl">{MESSAGES[locale].heading}</h1>
                <a
                  href={`/${locale}/`}
                  hrefLang={locale}
                  className="mt-1 inline-block text-muted underline underline-offset-4 transition-colors hover:text-accent-ink"
                >
                  {MESSAGES[locale].link}
                </a>
              </li>
            ))}
          </ul>
        </main>
      </body>
    </html>
  );
}
