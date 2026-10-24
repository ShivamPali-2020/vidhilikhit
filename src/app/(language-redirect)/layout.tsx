import type { Metadata } from "next";
import type { ReactNode } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { fontVariables } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: "Vidhilikhit",
  alternates: { canonical: `/${i18nConfig.defaultLocale}/` },
};

/**
 * Picks the visitor's language and redirects, before anything is drawn:
 * 1. the language they chose last time (saved by the language switcher),
 * 2. otherwise their browser language if it's Hindi or Marathi,
 * 3. otherwise English.
 * Built from config, so adding a language needs no change here.
 */
const redirectScript = `(function(){try{
var c=${JSON.stringify({ locales: i18nConfig.locales, fallback: i18nConfig.defaultLocale, key: i18nConfig.storageKey })};
var saved=null;try{saved=localStorage.getItem(c.key);}catch(e){}
var pick=c.locales.indexOf(saved)>-1?saved:null;
if(!pick){var langs=navigator.languages||[navigator.language||""];
for(var i=0;i<langs.length&&!pick;i++){var l=String(langs[i]).slice(0,2).toLowerCase();if(c.locales.indexOf(l)>-1)pick=l;}}
location.replace("/"+(pick||c.fallback)+"/");
}catch(e){}})();`;

/**
 * Root layout for `/` only. Its page redirects to a language; the meta refresh
 * is the fallback when JavaScript is off (and is what search engines follow).
 */
export default function LanguageRedirectLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: redirectScript }} />
        <meta httpEquiv="refresh" content={`0; url=/${i18nConfig.defaultLocale}/`} />
      </head>
      <body className="min-h-dvh bg-bg font-sans text-fg antialiased">{children}</body>
    </html>
  );
}
