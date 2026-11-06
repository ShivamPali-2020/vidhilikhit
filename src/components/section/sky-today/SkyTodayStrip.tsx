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
 * Baked in at build time; recalculated in the browser on a later day. On
 * phones all six sit still on a night-sky panel (two columns, so each can be
 * read at a glance); from md they are light cards, in one row on wide screens.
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
      {/* Phones: every reading at once on a night-sky panel; from md: light cards in a row. */}
      <div className="relative isolate mt-5 overflow-hidden rounded-[1.75rem] bg-brand-indigo p-3 ring-1 ring-brand-gold/20 md:overflow-visible md:rounded-none md:bg-transparent md:p-0 md:ring-0">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 -z-10 size-48 rounded-full bg-brand-gold/20 blur-3xl md:hidden" />
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 xl:grid-cols-6">
          {items.map(({ icon: Icon, label, value }) => (
            // Phones: the icon beside the label, the value under both; from md: the icon beside the text.
            <li
              key={label}
              className="grid min-w-0 grid-cols-[auto_1fr] content-start items-center gap-x-2 gap-y-1 rounded-2xl bg-brand-ivory/[0.07] p-3 ring-1 ring-brand-ivory/10 md:flex md:items-center md:gap-3 md:border md:border-border md:bg-surface/80 md:px-4 md:py-3 md:ring-0"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-gold/15 text-brand-gold md:size-auto md:bg-transparent md:text-accent-ink">
                <Icon className="size-3.5 md:size-5" aria-hidden />
              </span>
              <span className="contents md:block md:min-w-0">
                <span className="block min-w-0 text-xs text-brand-lavender md:text-muted">{label}</span>
                <span className="col-span-2 block font-semibold text-brand-ivory md:font-medium md:text-fg">{value}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
