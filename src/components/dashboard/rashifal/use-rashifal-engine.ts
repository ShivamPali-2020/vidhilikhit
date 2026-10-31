"use client";

import { useEffect, useState } from "react";
import { astroConfig } from "@/config/astro.config";
import { i18nConfig } from "@/config/i18n.config";
import { todayIn } from "@/lib/astro/rashifal-periods";
import { loadAstroNames, loadRashifalTemplates, loadSeedRashifalTemplates } from "@/lib/content/astro-loaders";
import type { AstroNames, Locale, RashifalPeriod, RashifalReading, RashifalSky, RashifalTemplates } from "@/types";

/** The Rashifal generator in the browser, with every language's names and sentences. */
export type RashifalEngine = {
  /** Today in the Rashifal's time zone. */
  today: string;
  names: Record<Locale, AstroNames>;
  /** The sentences on the website now. */
  published: Record<Locale, RashifalTemplates>;
  /** The repo's own sentences (what "Back to the original" goes back to). */
  seed: Record<Locale, RashifalTemplates>;
  /** One rashi's reading for the period around `date`, in a language, with the given sentences. */
  reading: (period: RashifalPeriod, date: string, rashi: number, locale: Locale, templates: RashifalTemplates) => RashifalReading;
};

type State = { status: "loading" } | { status: "error" } | { status: "ready"; engine: RashifalEngine };

const byLocale = async <T>(load: (locale: Locale) => Promise<T>): Promise<Record<Locale, T>> => {
  const values = await Promise.all(i18nConfig.locales.map(load));
  return Object.fromEntries(i18nConfig.locales.map((locale, index) => [locale, values[index]])) as Record<Locale, T>;
};

/**
 * Loads the astronomy engine and the sentences once, when the dashboard's
 * Rashifal page opens (they're not part of any other page). The sky of a
 * period is worked out once and shared by every rashi and language.
 */
export function useRashifalEngine(): State {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let active = true;
    Promise.all([
      import("@/lib/astro/rashifal"),
      import("@/lib/astro/rashifal-words"),
      byLocale(loadAstroNames),
      byLocale(loadRashifalTemplates),
      byLocale(loadSeedRashifalTemplates),
    ]).then(
      ([{ composeReading, rashifalSky }, { rashifalWords }, names, published, seed]) => {
        if (!active) return;
        const skies = new Map<string, RashifalSky>();
        const sky = (period: RashifalPeriod, date: string) => {
          const key = `${period}:${date}`;
          let found = skies.get(key);
          if (!found) {
            found = rashifalSky(period, date, astroConfig.timeZone, astroConfig.nodeType);
            skies.set(key, found);
          }
          return found;
        };
        const engine: RashifalEngine = {
          today: todayIn(astroConfig.timeZone),
          names,
          published,
          seed,
          reading: (period, date, rashi, locale, templates) => composeReading(sky(period, date), rashi, rashifalWords(locale, names[locale], templates)),
        };
        setState({ status: "ready", engine });
      },
      () => active && setState({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, []);

  return state;
}
