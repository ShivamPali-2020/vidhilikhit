"use client";

import { CircleCheck, CircleAlert, Moon, Star, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { NightBand } from "@/components/common/astro/NightBand";
import { tithiName } from "@/lib/astro/names";
import { formatTime } from "@/lib/format";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Locale, Panchang, UiDictionary } from "@/types";
import { firstSpan, panchangFacts, periods } from "./panchang-view";

type PanchangBandProps = {
  panchang: Panchang;
  names: AstroNames;
  labels: UiDictionary["tools"]["panchang"];
  locale: Locale;
};

type Highlight = { icon: LucideIcon; label: string; value: string; detail: string | null };

/**
 * The day at a glance, on a night-sky band: weekday, paksha and month; the
 * tithi and nakshatra in force at sunrise (with when they end), sunrise and
 * sunset; and the two times people look for most — Abhijit muhurta to use,
 * Rahu Kaal to avoid. The full panchang follows below. In the page's first
 * HTML, so it doesn't fade in.
 */
export function PanchangBand({ panchang, names, labels, locale }: PanchangBandProps) {
  const zone = panchang.place.timeZone;
  const facts = panchangFacts(panchang, names, labels, locale);
  const tithi = firstSpan(panchang.tithis, (i) => tithiName(i, names), panchang, labels, locale);
  const nakshatra = firstSpan(panchang.nakshatras, (i) => at(names.nakshatras, i), panchang, labels, locale);
  const highlights: Highlight[] = [
    { icon: Moon, label: labels.tithi, value: tithi.name, detail: tithi.until },
    { icon: Star, label: labels.nakshatra, value: nakshatra.name, detail: nakshatra.until },
    { icon: Sunrise, label: labels.sunrise, value: formatTime(panchang.sunrise, locale, zone), detail: null },
    { icon: Sunset, label: labels.sunset, value: formatTime(panchang.sunset, locale, zone), detail: null },
  ];
  const chips = [at(names.weekdays, panchang.vara), ...facts.calendar.slice(0, 2).map((fact) => fact.value)];
  const times = periods(panchang, labels, locale).filter((period) => period.key === "abhijit" || period.key === "rahuKaal");

  return (
    <NightBand entrance={false}>
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <li key={chip} className="rounded-full bg-brand-ivory/10 px-3 py-1.5 text-sm text-brand-ivory">
            {chip}
          </li>
        ))}
      </ul>

      <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {highlights.map(({ icon: Icon, label, value, detail }) => (
          <li key={label} className="min-w-0 rounded-3xl bg-brand-ivory/[0.06] p-4 ring-1 ring-brand-ivory/10 md:p-5">
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-gold/15 text-brand-gold">
              <Icon className="size-5" aria-hidden />
            </span>
            <p className="mt-3 text-xs text-brand-lavender">{label}</p>
            <p className="mt-1 break-words font-display text-xl font-semibold leading-tight text-brand-ivory md:text-2xl">
              {value}
            </p>
            {detail ? <p className="mt-0.5 text-sm text-brand-lavender/80">{detail}</p> : null}
          </li>
        ))}
      </ul>

      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {times.map((period) => {
          const Icon = period.good ? CircleCheck : CircleAlert;
          return (
            <li
              key={period.key}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-4 py-3 ring-1",
                period.good ? "bg-emerald-400/10 ring-emerald-300/25" : "bg-rose-400/10 ring-rose-300/25",
              )}
            >
              <Icon className={cn("size-5 shrink-0", period.good ? "text-emerald-300" : "text-rose-300")} aria-hidden />
              <span className="min-w-0">
                <span className="block text-xs text-brand-lavender">
                  {period.good ? labels.good : labels.avoid} · {period.label}
                </span>
                <span className="block font-semibold tabular-nums text-brand-ivory">{period.range}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </NightBand>
  );
}
