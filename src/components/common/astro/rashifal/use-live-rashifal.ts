"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { astroConfig } from "@/config/astro.config";
import { periodRange, todayIn } from "@/lib/astro/rashifal-periods";
import type { Locale, RashifalPeriod, RashifalReading } from "@/types";

/**
 * Readings baked in at build time, swapped for freshly calculated ones when
 * the visitor's "today" (Indian time) is past the period they were built for.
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
    if (initial[0]?.key === current) return;
    setRefreshing(true);
    try {
      const { liveRashifal } = await import("@/lib/astro/rashifal-live");
      setItems(toItems(await liveRashifal(period, locale)));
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
