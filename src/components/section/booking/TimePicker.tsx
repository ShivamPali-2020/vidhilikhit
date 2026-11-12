"use client";

import { ChevronLeft, ChevronRight, Globe2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { fillTemplate, formatDayParts, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AvailabilityDay, Locale } from "@/types";
import type { BookingContent } from "./booking.schema";

type TimePickerProps = {
  days: AvailabilityDay[];
  date: string | null;
  onDate: (date: string) => void;
  slot: string | null;
  onSlot: (slot: string) => void;
  labels: BookingContent["time"];
  locale: Locale;
  /** The visitor's own time zone when it isn't India's (to show their time too). */
  visitorZone: string | null;
  /** Narrower sidebar preview container (uses fewer columns per row so times never clip). */
  compact?: boolean;
};

const IST = "Asia/Kolkata";

/** Minutes after midnight in IST (India has no daylight saving). */
const istMinutes = (slot: string) => {
  const time = new Date(slot);
  return (time.getUTCHours() * 60 + time.getUTCMinutes() + 330) % 1440;
};

/** Morning before noon, afternoon before 5 pm, evening after. */
const groupOf = (slot: string): "morning" | "afternoon" | "evening" => {
  const minutes = istMinutes(slot);
  return minutes < 12 * 60 ? "morning" : minutes < 17 * 60 ? "afternoon" : "evening";
};

/**
 * Choosing the time: a strip of the next 31 days (closed or full days are
 * dimmed), then that day's open times grouped into morning, afternoon and
 * evening. Times are India time; visitors abroad also see their own clock
 * for the time they pick.
 */
export function TimePicker({ days, date, onDate, slot, onSlot, labels, locale, visitorZone, compact = false }: TimePickerProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const day = days.find((item) => item.date === date);
  const groups = (["morning", "afternoon", "evening"] as const)
    .map((group) => ({ group, slots: (day?.slots ?? []).filter((item) => groupOf(item) === group) }))
    .filter((entry) => entry.slots.length > 0);

  // Keep the chosen day in view (it starts on the first day with times) by
  // scrolling the strip only: scrollIntoView would also scroll the page down
  // to the strip when it's below the fold on phones.
  useEffect(() => {
    const strip = stripRef.current;
    const chosen = strip?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (!strip || !chosen) return;
    const offset = chosen.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollTo({ left: strip.scrollLeft + offset - (strip.clientWidth - chosen.offsetWidth) / 2 });
  }, [date]);

  const scrollBy = (direction: 1 | -1) =>
    stripRef.current?.scrollBy({ left: direction * stripRef.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="text-sm font-medium text-fg">{labels.dayLabel}</p>
        <div className="hidden gap-1 md:flex">
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label={labels.earlier}
            className="grid size-9 place-items-center rounded-full border border-border text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label={labels.later}
            className="grid size-9 place-items-center rounded-full border border-border text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div
        ref={stripRef}
        className="-mx-1 mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]"
      >
        {days.map((item, index) => {
          const parts = formatDayParts(item.date, locale);
          const open = item.slots.length > 0;
          const chosen = item.date === date;
          const name = index === 0 ? labels.today : index === 1 ? labels.tomorrow : parts.weekday;
          return (
            <button
              key={item.date}
              type="button"
              disabled={!open}
              aria-pressed={chosen}
              aria-label={`${name} ${parts.day} ${parts.month}${open ? `, ${fillTemplate(labels.openCount, { count: item.slots.length })}` : ""}`}
              onClick={() => onDate(item.date)}
              className={cn(
                "flex w-[4.5rem] shrink-0 snap-start flex-col items-center rounded-2xl border px-1 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                chosen
                  ? "border-transparent bg-primary text-on-primary shadow-[0_10px_24px_-12px_rgb(var(--c-primary)/0.8)]"
                  : open
                    ? "border-border bg-bg text-fg hover:border-accent-ink/50"
                    : "cursor-not-allowed border-dashed border-border bg-transparent text-muted/50",
              )}
            >
              <span className={cn("max-w-full truncate text-[11px] font-medium", chosen ? "text-on-primary/80" : "text-muted")}>{name}</span>
              <span className="font-display text-xl font-semibold leading-tight">{parts.day}</span>
              <span className={cn("text-[11px]", chosen ? "text-on-primary/80" : "text-muted")}>{parts.month}</span>
              <span
                aria-hidden
                className={cn("mt-1 size-1.5 rounded-full", open ? (chosen ? "bg-brand-gold" : "bg-emerald-500") : "bg-transparent")}
              />
            </button>
          );
        })}
      </div>

      <p className="mt-6 text-sm font-medium text-fg">{labels.timeLabel}</p>
      {groups.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-subtle px-4 py-5 text-center text-sm text-muted">{labels.closed}</p>
      ) : (
        <div className="mt-3 space-y-5">
          {groups.map(({ group, slots }) => (
            <div key={group} role="group" aria-label={labels[group]}>
              <p className="text-xs font-semibold text-muted [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.14em]">{labels[group]}</p>
              <div className={cn("mt-2 grid gap-2", compact ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-5")}>
                {slots.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={item === slot}
                    onClick={() => onSlot(item)}
                    className={cn(
                      "h-11 whitespace-nowrap rounded-xl border px-2 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm",
                      item === slot
                        ? "border-transparent bg-primary text-on-primary"
                        : "border-border bg-bg text-fg hover:border-accent-ink/60 hover:bg-subtle",
                    )}
                  >
                    {formatTime(item, locale, IST)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <Globe2 className="size-3.5 text-accent-ink" aria-hidden />
        {labels.zone}
        {slot && visitorZone ? (
          <span className="font-medium text-fg">{fillTemplate(labels.yourTime, { time: formatTime(slot, locale, visitorZone) })}</span>
        ) : null}
      </p>
    </div>
  );
}
