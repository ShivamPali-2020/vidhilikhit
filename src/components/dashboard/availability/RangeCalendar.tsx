"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { weekdayName } from "@/lib/dashboard/hours";
import { cn } from "@/lib/utils/cn";
import type { DashboardContent } from "../dashboard.schema";

type Labels = DashboardContent["availability"]["timeOff"];

type RangeCalendarProps = {
  /** "range": tap the first day, then the last; "single": tap one day. */
  mode: "range" | "single";
  /** Chosen days, `YYYY-MM-DD` (India dates); `end` equals `start` for one day. */
  start: string | null;
  end: string | null;
  onChange: (start: string, end: string) => void;
  /** Today (India): earlier days can't be chosen. */
  today: string;
  /** Days with a request or confirmed session (a gold dot). */
  booked: ReadonlySet<string>;
  /** Days already off (hatched). */
  away: ReadonlySet<string>;
  labels: Labels;
};

const monthOf = (date: string) => date.slice(0, 7);
const shiftMonth = (month: string, by: number) => {
  const [year = 2000, number = 1] = month.split("-").map(Number);
  const moved = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${moved.getUTCFullYear()}-${String(moved.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** The month's days as rows of a Sunday-first grid (null = blank before the 1st or after the last). */
const gridOf = (month: string): (string | null)[] => {
  const [year = 2000, number = 1] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: first }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
};

const monthTitle = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`));
const dayTitle = (date: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/**
 * A month to tap days on: the chosen stretch highlighted from its first to
 * its last day, days with bookings marked with a gold dot and days already
 * off hatched, so it's clear at a glance what time off would touch.
 */
export function RangeCalendar({ mode, start, end, onChange, today, booked, away, labels }: RangeCalendarProps) {
  const [month, setMonth] = useState(monthOf(start ?? today));
  // In range mode, the first tap picks the start; the second the end.
  const [picking, setPicking] = useState<"start" | "end">("start");

  const pick = (date: string) => {
    if (mode === "single" || picking === "start" || !start) {
      onChange(date, date);
      setPicking(mode === "range" ? "end" : "start");
      return;
    }
    onChange(date < start ? date : start, date < start ? start : date);
    setPicking("start");
  };

  const cells = gridOf(month);
  const canGoBack = month > monthOf(today);

  return (
    <div className="rounded-3xl border border-border bg-bg p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          disabled={!canGoBack}
          aria-label={labels.previousMonth}
          className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="font-display font-semibold text-fg" aria-live="polite">
          {monthTitle(month)}
        </p>
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, 1))}
          aria-label={labels.nextMonth}
          className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold text-muted" aria-hidden>
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} className="py-1">
            {weekdayName(index, "short").slice(0, 2)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((date, index) => {
          if (!date) return <span key={`blank-${index}`} />;
          const past = date < today;
          const isStart = date === start;
          const isEnd = date === end;
          const inside = Boolean(start && end && date > start && date < end);
          const ends = isStart || isEnd;
          return (
            <span
              key={date}
              className={cn(
                "relative flex justify-center",
                inside && "bg-primary/10",
                isStart && end && end !== start && "bg-gradient-to-r from-transparent from-50% to-primary/10 to-50%",
                isEnd && start && end !== start && "bg-gradient-to-l from-transparent from-50% to-primary/10 to-50%",
              )}
            >
              <button
                type="button"
                disabled={past}
                onClick={() => pick(date)}
                aria-pressed={ends || inside}
                aria-label={dayTitle(date)}
                className={cn(
                  "relative grid size-10 place-items-center rounded-full text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  ends ? "bg-primary text-on-primary shadow-[0_8px_20px_-10px_rgb(var(--c-primary)/0.9)]" : past ? "text-muted/40" : "text-fg hover:bg-subtle",
                  !ends && away.has(date) && "bg-[repeating-linear-gradient(135deg,rgb(var(--c-border))_0_2px,transparent_2px_6px)]",
                  date === today && !ends && "ring-1 ring-accent-ink/60",
                )}
              >
                {Number(date.slice(8))}
                {booked.has(date) ? (
                  <span aria-hidden className={cn("absolute bottom-1 size-1 rounded-full", ends ? "bg-brand-gold" : "bg-accent-ink")} />
                ) : null}
              </button>
            </span>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-1.5 rounded-full bg-accent-ink" />
          {labels.legendBooked}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-3.5 rounded-full bg-[repeating-linear-gradient(135deg,rgb(var(--c-border))_0_2px,transparent_2px_6px)]" />
          {labels.legendOff}
        </span>
      </div>
    </div>
  );
}
