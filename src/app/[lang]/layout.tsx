import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer } from "@/components/common/layout/Footer";
import { Header } from "@/components/common/layout/Header";
import { MobileTabBar } from "@/components/common/layout/MobileTabBar";
import { Providers } from "@/components/common/providers/Providers";
import { JourneyTracker } from "@/components/common/JourneyTracker";
import { WhatsAppButton } from "@/components/common/WhatsAppButton";
import { i18nConfig, isLocale } from "@/config/i18n.config";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { fontVariables } from "@/lib/fonts";
import { getDictionary } from "@/lib/i18n/dictionary";
import { hasMobileTabBar } from "@/lib/navigation";
import { buildSiteMetadata } from "@/lib/seo/metadata";
import { deviceThemeScript } from "@/lib/theme/device-theme";
import { cn } from "@/lib/utils/cn";
import "../globals.css";

/** Only the configured languages exist; anything else is a 404. */
export const dynamicParams = false;

/** Builds every page once per language (`/en/…`, `/hi/…`, `/mr/…`). */
export function generateStaticParams() {
  return i18nConfig.locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return buildSiteMetadata(lang, dict.brand.tagline);
}

/**
 * Root layout for every language. Sets `<html lang>`, fonts and theme, and
 * wraps pages in the header, footer and mobile tab bar.
 */
export default async function LanguageLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, names] = await Promise.all([getDictionary(lang), getAstroNames(lang)]);

  return (
    // `suppressHydrationWarning`: the theme class is added before React loads (`deviceThemeScript`, then next-themes).
    // `overflow-x-clip`: the page itself never scrolls sideways on phones (rows that swipe scroll inside themselves).
    <html lang={lang} className={cn(fontVariables, "overflow-x-clip")} suppressHydrationWarning>
      <head>
        {/* The device's starting theme (dark on laptops, light on phones), before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: deviceThemeScript }} />
      </head>
      <body
        className={cn(
          "min-h-dvh bg-bg font-sans text-fg antialiased selection:bg-accent/30",
          hasMobileTabBar() && "pb-20 md:pb-0",
        )}
      >
        <Providers>
          <a
            href="#main"
            className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
          >
            {dict.a11y.skipToContent}
          </a>
          <Header locale={lang} dict={dict} rashiNames={names.rashis.map((rashi) => rashi.name)} />
          {/* Moves down by the offer banner's height while one shows (set by `OfferBanner`). */}
          <main id="main" className="pt-[var(--offer-banner,0px)] transition-[padding] duration-300">
            {children}
          </main>
          <Footer locale={lang} dict={dict} />
          <WhatsAppButton label={dict.a11y.whatsapp} message={dict.booking.general} aboveTabBar={hasMobileTabBar()} />
          <MobileTabBar locale={lang} dict={dict} />
          {/* Insights' tracking: an anonymous visitor ID, no cookies (docs/dashboard/SKILL.md → Insights → Tracking). */}
          <JourneyTracker refLine={dict.booking.whatsappRef} sourceLine={dict.booking.whatsappSource} codeLine={dict.booking.whatsappCode} />
        </Providers>
      </body>
    </html>
  );
}
