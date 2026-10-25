"use client";

import { CalendarDays, Clock3, MapPin } from "lucide-react";
import { m } from "motion/react";
import type { ReactNode } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { StarField } from "@/components/common/StarField";
import { formatClockTime, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, Locale, UiDictionary } from "@/types";

type NightBandProps = {
  children: ReactNode;
  /**
   * Rise in when it appears (default). Turn off for a band that is in the
   * page's first HTML (the Panchang), which must be visible before JavaScript.
   */
  entrance?: boolean;
  className?: string;
};

/**
 * The headline panel of a tool result: night-sky indigo (the same in both
 * themes) with stars and two soft glows, gold and rose. Text inside uses the
 * `brand` ivory, lavender and gold.
 */
export function NightBand({ children, entrance = true, className }: NightBandProps) {
  return (
    <m.div
      initial={entrance ? { opacity: 0, y: 16 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE_OUT_SOFT }}
      className={cn(
        "relative isolate overflow-hidden rounded-[2rem] bg-brand-indigo px-4 py-8 text-brand-ivory ring-1 ring-brand-gold/20 sm:px-6 md:px-10 md:py-10",
        className,
      )}
    >
      <StarField className="-z-10 [&>span]:bg-brand-ivory/60" />
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-16 -z-10 size-72 rounded-full bg-brand-gold/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-24 -z-10 size-72 rounded-full bg-rose-400/20 blur-3xl" />
      {children}
    </m.div>
  );
}

type BirthChipsProps = {
  birth: BirthDetails;
  labels: UiDictionary["tools"]["form"];
  locale: Locale;
  className?: string;
};

/** The birth details a result was made from — date, time, place — as small chips on a `NightBand`. */
export function BirthChips({ birth, labels, locale, className }: BirthChipsProps) {
  const chips = [
    { icon: CalendarDays, label: labels.date, value: formatLongDate(birth.date, locale) },
    { icon: Clock3, label: labels.time, value: formatClockTime(birth.time, labels.picker) },
    { icon: MapPin, label: labels.place, value: birth.place.name },
  ];
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {chips.map(({ icon: Icon, label, value }) => (
        <li
          key={label}
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-brand-ivory/10 px-3 py-1.5 text-sm text-brand-ivory"
        >
          <Icon className="size-4 shrink-0 text-brand-gold" aria-hidden />
          <span className="sr-only">{label}: </span>
          <span className="truncate">{value}</span>
        </li>
      ))}
    </ul>
  );
}
