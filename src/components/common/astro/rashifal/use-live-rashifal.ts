"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { astroConfig } from "@/config/astro.config";
import { getPublicEnv } from "@/config/env";
import { applyOverrides, fetchOverrides } from "@/lib/astro/rashifal-overrides";
import { periodRange, todayIn } from "@/lib/astro/rashifal-periods";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";

/**
 * Readings baked in at build time, swapped for freshly calculated ones when
 * the visitor's "today" (Indian time) is past the period they were built for,
 * or when Siddhesh has written his own reading for the period since (asked of
 * Supabase on every visit, so it shows at once).
 * `toItems` turns full readings into what the component shows (e.g. summaries).
 * One period per hook: give the component a `key` per period to switch.
 */
export const useLiveRashifal = <T extends { key: string }>(
  period: RashifalPeriod,
  initial: T[],
  locale: Locale,
  toItems: (readings: RashifalReading[]) => T[],
) => {
  const [items, setItems] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useEffectEvent(async () => {
    const current = periodRange(period, todayIn(astroConfig.timeZone)).key;
    const env = getPublicEnv();
    const overrides = await fetchOverrides({ url: env.supabaseUrl, key: env.supabasePublishableKey }, period, current, locale);
    if (initial[0]?.key === current && overrides.length === 0) return;
    setRefreshing(true);
    try {
      const { liveRashifal } = await import("@/lib/astro/rashifal-live");
      setItems(toItems(applyOverrides(await liveRashifal(period, locale), overrides, locale)));
    } finally {
      setRefreshing(false);
    }
  });

  useEffect(() => {
    // After the page has painted and settled, so the check never delays the first view.
    const timer = window.setTimeout(() => void refresh(), 300);
    return () => window.clearTimeout(timer);
  }, [period]);

  return { items, refreshing };
};
