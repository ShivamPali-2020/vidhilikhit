import type { Metadata } from "next";
import type { ReactNode } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { fontVariables } from "@/lib/fonts";
import { languageRedirectScript } from "@/lib/i18n/redirect-script";
import "../globals.css";

export const metadata: Metadata = {
  title: "Vidhilikhit",
  alternates: { canonical: `/${i18nConfig.defaultLocale}/` },
};

/**
 * Root layout for `/` only. Its script picks a language and jumps there,
 * keeping the link's words and the site that sent them
 * (`languageRedirectScript`); the meta refresh is the fallback when
 * JavaScript is off (and is what search engines follow).
 */
export default function LanguageRedirectLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: languageRedirectScript() }} />
        <meta httpEquiv="refresh" content={`0; url=/${i18nConfig.defaultLocale}/`} />
      </head>
      <body className="min-h-dvh bg-bg font-sans text-fg antialiased">{children}</body>
    </html>
  );
}
