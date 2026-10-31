"use client";

import { ArrowRight, Moon, Sparkle, Sunrise, Sunset, TimerOff, Waves, type LucideIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { tithiName } from "@/lib/astro/names";
import { localDateKey } from "@/lib/astro/time";
import { fillTemplate, formatLongDate, formatTime } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type { AstroNames, Locale, Panchang, SkyTodayContent, UiDictionary } from "@/types";

type SkyTodayStripProps = {
  content: SkyTodayContent;
  initial: Panchang;
  names: AstroNames;
  labels: UiDictionary["tools"]["panchang"];
  locale: Locale;
};

type Item = { icon: LucideIcon; label: string; value: string };

/** "4:23 pm" never breaks between the number and "pm"; a range may break only around the dash. */
const keepTogether = (time: string): string => time.replace(/\s/g, "\u00a0");

/**
 * Today's tithi, nakshatra, yoga, sunrise, sunset and Rahu Kaal for Pusad.
 * Baked in at build time; recalculated in the browser on a later day. A
 * gentle marquee on phones, a single row on wider screens.
 */
export function SkyTodayStrip({ content, initial, names, labels, locale }: SkyTodayStripProps) {
  const [panchang, setPanchang] = useState(initial);

  const refresh = useEffectEvent(async () => {
    const today = localDateKey(new Date(), initial.place.timeZone);
    if (today === initial.date) return;
    const { calculatePanchang } = await import("@/lib/astro/panchang");
    setPanchang(calculatePanchang(today, initial.place));
  });
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 300);
    return () => window.clearTimeout(timer);
  }, []);

  const zone = panchang.place.timeZone;
  const items: Item[] = [
    { icon: Moon, label: labels.tithi, value: tithiName(at(panchang.tithis, 0).index, names) },
    { icon: Sparkle, label: labels.nakshatra, value: at(names.nakshatras, at(panchang.nakshatras, 0).index) },
    { icon: Waves, label: labels.yoga, value: at(names.yogas, at(panchang.yogas, 0).index) },
    { icon: Sunrise, label: labels.sunrise, value: formatTime(panchang.sunrise, locale, zone) },
    { icon: Sunset, label: labels.sunset, value: formatTime(panchang.sunset, locale, zone) },
    {
      icon: TimerOff,
      label: labels.rahuKaal,
      value: `${keepTogether(formatTime(panchang.rahuKaal.start, locale, zone))} – ${keepTogether(formatTime(panchang.rahuKaal.end, locale, zone))}`,
    },
  ];

  const list = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-stretch gap-3 pr-3 md:grid md:w-full md:grid-cols-3 md:pr-0 xl:grid-cols-6"
    >
      {items.map(({ icon: Icon, label, value }) => (
        <li
          key={label}
          className="flex min-w-max items-center gap-3 rounded-2xl border border-border bg-surface/80 px-4 py-3 md:min-w-0"
        >
          <Icon className="size-5 shrink-0 text-accent-ink" aria-hidden />
          <span className="min-w-0">
            <span className="block text-xs text-muted">{label}</span>
            <span className="block font-medium text-fg">{value}</span>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="font-display text-2xl font-semibold text-fg">
          {content.title}{" "}
          <span className="text-base font-normal text-muted">
            · {formatLongDate(panchang.date, locale)} ·{" "}
            {fillTemplate(content.placeLine, { place: panchang.place.name.split(",")[0] ?? "" })}
          </span>
        </h2>
        <LocalizedLink
          href={content.cta.href}
          locale={locale}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
        >
          {content.cta.label}
          <ArrowRight className="size-4" aria-hidden />
        </LocalizedLink>
      </div>
      {/* Two copies scroll as one band on phones; the second is hidden from screen readers and from md up. */}
      <div className="-mx-4 mt-5 overflow-hidden px-4 md:mx-0 md:px-0">
        <div className="flex w-max motion-safe:animate-marquee md:w-full md:animate-none">
          {list(false)}
          <div className="flex md:hidden">{list(true)}</div>
        </div>
      </div>
    </div>
  );
}
