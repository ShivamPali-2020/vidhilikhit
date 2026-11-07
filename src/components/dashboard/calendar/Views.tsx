"use client";

import { ChevronLeft, ChevronRight, Layers } from "lucide-react";
import { m } from "motion/react";
import { dayItems, daySummary, stepAnchor, viewDates, type DayItem } from "@/lib/calendar/calendar";
import type { AstroDay } from "@/lib/calendar/astro-days";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { CalendarBooking } from "@/types";
import { TONE_DOT, rangeLabel, shortTime, toneOf, type CalendarLabels } from "./parts";

const weekdayInitials = Array.from({ length: 7 }, (_, index) =>
  new Date(Date.UTC(2026, 10, 2 + index)).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
);

/**
 * A month: six weeks, each day with its date, tithi (a moon on Purnima and
 * Amavasya), how busy it is (deeper colour, more dots), and on computers the
 * first few bookings by name. A tap opens that day.
 */
export function MonthView({
  anchor,
  today,
  bookings,
  astro,
  showPanchang,
  showClosed,
  now,
  labels,
  onPickDay,
}: {
  anchor: string;
  today: string;
  bookings: CalendarBooking[];
  astro: Record<string, AstroDay>;
  showPanchang: boolean;
  showClosed: boolean;
  now: number;
  labels: CalendarLabels;
  onPickDay: (date: string) => void;
}) {
  const month = anchor.slice(0, 7);
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border">
        {weekdayInitials.map((name) => (
          <span key={name} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {viewDates("month", anchor).map((date, index) => {
          const { sessions, requests } = daySummary(bookings, date);
          const items = dayItems(bookings, date, showClosed);
          const inMonth = date.startsWith(month);
          const day = astro[date];
          const busy = sessions + requests;
          return (
            <m.button
              key={date}
              type="button"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: Math.min(index * 0.008, 0.3) }}
              onClick={() => onPickDay(date)}
              className={cn(
                "relative flex min-h-[4.75rem] min-w-0 flex-col items-stretch gap-1 border-b border-l border-border p-1.5 text-left transition-colors [&:nth-child(7n+1)]:border-l-0 hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:min-h-[7.25rem]",
                !inMonth && "bg-bg/60",
                busy >= 5 ? "bg-primary/[0.09]" : busy >= 3 ? "bg-primary/[0.06]" : busy >= 1 ? "bg-primary/[0.03]" : "",
              )}
            >
              <span className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums",
                    date === today ? "bg-primary text-on-primary" : inMonth ? "text-fg" : "text-muted/60",
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {requests > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 text-[10px] font-bold text-on-accent">{requests}</span>
                ) : null}
              </span>
              {showPanchang && day ? (
                <span className={cn("truncate text-[10px] leading-tight", day.moon ? "font-semibold text-accent-ink" : "text-muted")}>
                  {day.moon === "purnima" ? "● " : day.moon === "amavasya" ? "○ " : ""}
                  {day.tithi.split(" ").at(-1)}
                </span>
              ) : null}
              {/* Phones: dots. Computers: the first bookings by name. */}
              <span className="flex flex-wrap gap-0.5 sm:hidden">
                {items.slice(0, 6).map((item) => (
                  <span key={item.id} className={cn("size-1.5 rounded-full", item.kind === "stack" ? "bg-accent" : TONE_DOT[toneOf(item.booking, now)])} />
                ))}
              </span>
              <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                {items.slice(0, 3).map((item) => (
                  <MonthChip key={item.id} item={item} now={now} labels={labels} />
                ))}
                {items.length > 3 ? <span className="px-1 text-[10px] font-semibold text-muted">{fillTemplate(labels.month.more, { count: items.length - 3 })}</span> : null}
              </span>
            </m.button>
          );
        })}
      </div>
    </div>
  );
}

function MonthChip({ item, now, labels }: { item: DayItem; now: number; labels: CalendarLabels }) {
  if (item.kind === "stack") {
    return (
      <span className={cn("truncate rounded-md px-1 text-[10px] font-semibold", item.takenBy ? "border border-accent/50 text-muted" : "bg-accent/25 text-fg")}>
        {fillTemplate(item.takenBy ? labels.stack.taken : labels.stack.count, { count: item.requests.length })}
      </span>
    );
  }
  const tone = toneOf(item.booking, now);
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1 truncate rounded-md px-1 text-[10px] font-medium",
        tone === "session" ? "bg-primary text-on-primary" : tone === "request" ? "bg-accent/25 text-fg" : "bg-subtle text-muted",
        tone === "closed" && "line-through",
      )}
    >
      <span className="shrink-0 tabular-nums opacity-80">{shortTime(item.booking.startsAt)}</span>
      <span className="truncate">{item.booking.name.split(" ")[0]}</span>
    </span>
  );
}

/**
 * Two weeks as a list, day by day (days with nothing left out), like
 * Google's Schedule: the time, a colour bar, who and what. Requests for the
 * same time are one row that opens "Who gets …?".
 */
export function ScheduleView({
  anchor,
  today,
  bookings,
  astro,
  showPanchang,
  showClosed,
  now,
  labels,
  serviceNames,
  onBooking,
  onStack,
  onLater,
}: {
  anchor: string;
  today: string;
  bookings: CalendarBooking[];
  astro: Record<string, AstroDay>;
  showPanchang: boolean;
  showClosed: boolean;
  now: number;
  labels: CalendarLabels;
  serviceNames: Record<string, string>;
  onBooking: (booking: CalendarBooking) => void;
  onStack: (item: Extract<DayItem, { kind: "stack" }>) => void;
  onLater: () => void;
}) {
  const days = viewDates("schedule", anchor)
    .map((date) => ({ date, items: dayItems(bookings, date, showClosed) }))
    .filter((day) => day.items.length > 0);
  return (
    <div className="space-y-3">
      {days.length === 0 ? <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-sm text-muted">{labels.schedule.empty}</p> : null}
      {days.map(({ date, items }) => {
        const day = new Date(`${date}T00:00:00Z`);
        return (
          <section key={date} className="flex gap-3 rounded-3xl border border-border bg-surface p-3 sm:gap-5 sm:p-4">
            <div className="w-12 shrink-0 text-center sm:w-16">
              <p className={cn("text-[11px] font-semibold uppercase tracking-wide", date === today ? "text-primary" : "text-muted")}>
                {day.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}
              </p>
              <p className={cn("mx-auto mt-0.5 grid size-10 place-items-center rounded-full font-display text-xl font-semibold tabular-nums", date === today ? "bg-primary text-on-primary" : "text-fg")}>
                {day.getUTCDate()}
              </p>
              <p className="mt-0.5 text-[10px] text-muted">{day.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</p>
            </div>
            <div className="min-w-0 flex-1">
              {showPanchang && astro[date] ? (
                <p className={cn("mb-2 truncate text-xs", astro[date].moon ? "font-semibold text-accent-ink" : "text-muted")}>
                  {astro[date].tithi} · {astro[date].nakshatra}
                </p>
              ) : null}
              <ul className="space-y-1.5">
                {items.map((item) =>
                  item.kind === "stack" ? (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onStack(item)}
                        className="flex w-full items-center gap-3 rounded-2xl border-2 border-accent bg-accent/15 px-3 py-2.5 text-left transition-colors hover:bg-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-fg sm:w-20">{shortTime(item.start)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">
                            {fillTemplate(item.takenBy ? labels.stack.taken : labels.stack.count, { count: item.requests.length })}
                          </span>
                          <span className="block truncate text-xs text-muted">{item.requests.map((request) => request.name).join(", ")}</span>
                        </span>
                      </button>
                    </li>
                  ) : (
                    <li key={item.id}>
                      <ScheduleRow booking={item.booking} now={now} labels={labels} serviceNames={serviceNames} onBooking={onBooking} />
                    </li>
                  ),
                )}
              </ul>
            </div>
          </section>
        );
      })}
      <button
        type="button"
        onClick={onLater}
        className="mx-auto flex h-11 items-center gap-1 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {labels.schedule.later}
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function ScheduleRow({
  booking,
  now,
  labels,
  serviceNames,
  onBooking,
}: {
  booking: CalendarBooking;
  now: number;
  labels: CalendarLabels;
  serviceNames: Record<string, string>;
  onBooking: (booking: CalendarBooking) => void;
}) {
  const tone = toneOf(booking, now);
  return (
    <button
      type="button"
      onClick={() => onBooking(booking)}
      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="w-16 shrink-0 text-xs tabular-nums text-muted sm:w-20">{rangeLabel(booking.startsAt, booking.endsAt).split(" – ")[0]}</span>
      <span aria-hidden className={cn("h-9 w-1 shrink-0 rounded-full", TONE_DOT[tone])} />
      <span className="min-w-0 flex-1">
        <span className={cn("flex items-center gap-1.5 truncate text-sm font-semibold", tone === "closed" ? "text-muted line-through" : "text-fg")}>
          {booking.consultations ? <Layers className="size-3.5 shrink-0 text-accent-ink" aria-hidden /> : null}
          <span className="truncate">{booking.name}</span>
        </span>
        <span className="block truncate text-xs text-muted">
          {serviceNames[booking.serviceSlug] ?? booking.serviceSlug} · {labels.sheet.status[booking.status]}
        </span>
      </span>
    </button>
  );
}

/** A small month to jump around: today ringed, the days on view filled, a dot where something is booked. */
export function MiniMonth({
  month,
  onMonth,
  selected,
  today,
  marked,
  labels,
  onPick,
}: {
  /** Any date in the month shown. */
  month: string;
  onMonth: (month: string) => void;
  selected: readonly string[];
  today: string;
  marked: ReadonlySet<string>;
  labels: CalendarLabels;
  onPick: (date: string) => void;
}) {
  const first = `${month.slice(0, 7)}-01`;
  const dates = viewDates("month", first);
  const title = new Date(`${first}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="w-full select-none">
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="font-display text-sm font-semibold text-fg">{title}</p>
        <span className="flex">
          <button type="button" onClick={() => onMonth(stepAnchor("month", first, -1))} aria-label={labels.previousMonth} className="grid size-8 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => onMonth(stepAnchor("month", first, 1))} aria-label={labels.nextMonth} className="grid size-8 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center">
        {weekdayInitials.map((name) => (
          <span key={name} className="py-1 text-[10px] font-semibold text-muted">
            {name.slice(0, 1)}
          </span>
        ))}
        {dates.map((date) => {
          const on = selected.includes(date);
          const inMonth = date.startsWith(first.slice(0, 7));
          return (
            <button
              key={date}
              type="button"
              onClick={() => onPick(date)}
              aria-label={date}
              aria-pressed={on}
              className={cn(
                "relative mx-auto grid size-8 place-items-center rounded-full text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                on ? "bg-primary/15 font-semibold text-fg" : "hover:bg-subtle",
                date === today && "ring-2 ring-primary",
                !inMonth && "text-muted/50",
              )}
            >
              {Number(date.slice(8))}
              {marked.has(date) ? <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-accent" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
