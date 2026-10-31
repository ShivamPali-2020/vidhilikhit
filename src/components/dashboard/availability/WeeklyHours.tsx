"use client";

import { ChevronDown, Copy, Plus, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useRef } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { availabilityChoices } from "@/config/booking.config";
import { dayHoursProblem } from "@/lib/booking-rules/availability";
import { clockLabel, minutesOf, nextRange, timeOptions, WEEK_ORDER, weekdayName } from "@/lib/dashboard/hours";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BookingRules, OpenHours } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { Switch } from "../ui/controls";

type Week = BookingRules["hours"];
type Labels = DashboardContent["availability"]["hours"];

/** The stretch of the day the timeline bars draw: 6 am to 10 pm. */
const TRACK = { from: 6 * 60, to: 22 * 60 } as const;
const TICKS = ["06:00", "12:00", "18:00"] as const;
const OPTIONS = timeOptions(availabilityChoices);

/** One day's hours as gold bars on a 6 am–10 pm track. */
function DayBar({ day }: { day: OpenHours }) {
  const span = TRACK.to - TRACK.from;
  return (
    <div className="relative h-2.5 overflow-hidden rounded-full bg-subtle" aria-hidden>
      {TICKS.slice(1).map((tick) => (
        <span key={tick} className="absolute inset-y-0 w-px bg-border" style={{ left: `${((minutesOf(tick) - TRACK.from) / span) * 100}%` }} />
      ))}
      {day.map(([open, close]) => {
        const start = Math.max(minutesOf(open), TRACK.from);
        const end = Math.min(minutesOf(close), TRACK.to);
        if (end <= start) return null;
        return (
          <m.span
            key={`${open}-${close}`}
            className="absolute inset-y-0 origin-left rounded-full bg-gradient-to-r from-accent to-accent-ink/80"
            style={{ left: `${((start - TRACK.from) / span) * 100}%`, width: `${((end - start) / span) * 100}%` }}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.45, ease: EASE_OUT_SOFT }}
          />
        );
      })}
    </div>
  );
}

/** A compact native time select ("10:00 am"); phones open their own wheel. */
function TimeChoice({ label, value, onChange, invalid }: { label: string; value: string; onChange: (value: string) => void; invalid: boolean }) {
  const options = OPTIONS.includes(value) ? OPTIONS : [value, ...OPTIONS].sort();
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid || undefined}
        className={cn(
          "h-10 cursor-pointer appearance-none rounded-xl border border-transparent bg-subtle pl-3 pr-7 text-base font-medium tabular-nums text-fg sm:text-sm",
          "transition-colors hover:border-accent-ink/40 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 dark:[color-scheme:dark]",
          "aria-[invalid=true]:border-rose-500",
        )}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {clockLabel(option)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
    </span>
  );
}

type WeeklyHoursProps = {
  hours: Week;
  onChange: (hours: Week) => void;
  /** Copies one day's hours to every other open day (the page offers Undo). */
  onCopy: (weekday: number) => void;
  labels: Labels;
};

/**
 * The week, Monday first: each day with an open/closed switch, a timeline bar
 * of its hours, and its stretches of hours as time pairs that can be changed,
 * added and removed. Closing a day remembers its hours, so opening it again
 * brings them back. Problems (overlaps, closing before opening) show under
 * the day, and the page won't save until they're fixed.
 */
export function WeeklyHours({ hours, onChange, onCopy, labels }: WeeklyHoursProps) {
  // Hours of days closed here, to bring back if they're opened again.
  const remembered = useRef(new Map<number, OpenHours>());

  const dayAt = (weekday: number): OpenHours => hours[weekday] ?? [];
  const setDay = (weekday: number, day: OpenHours) => onChange(hours.map((value, index) => (index === weekday ? day : value)) as unknown as Week);

  const toggle = (weekday: number, open: boolean) => {
    if (!open) {
      remembered.current.set(weekday, dayAt(weekday));
      setDay(weekday, []);
      return;
    }
    // Reopen with what it had, else the hours most days share, else 10–1.
    const common = hours.find((day) => day.length > 0);
    setDay(weekday, remembered.current.get(weekday) ?? common ?? [["10:00", "13:00"]]);
  };

  const setTime = (weekday: number, index: number, side: 0 | 1, value: string) =>
    setDay(
      weekday,
      dayAt(weekday).map((pair, i) => (i !== index ? pair : side === 0 ? ([value, pair[1]] as const) : ([pair[0], value] as const))),
    );

  const addRange = (weekday: number) => {
    const range = nextRange(dayAt(weekday), availabilityChoices);
    if (range) setDay(weekday, [...dayAt(weekday), range]);
  };

  const removeRange = (weekday: number, index: number) => setDay(weekday, dayAt(weekday).filter((_, i) => i !== index));

  return (
    <div>
      {/* The time scale over the bars (from `sm`, where the bars show). */}
      <div className="mb-2 hidden grid-cols-[3rem_6.5rem_minmax(0,1fr)_2.5rem] gap-3 sm:grid" aria-hidden>
        <span />
        <span />
        <span className="relative h-4 text-[11px] text-muted">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${((minutesOf(tick) - TRACK.from) / (TRACK.to - TRACK.from)) * 100}%` }}>
              {clockLabel(tick).replace(":00", "")}
            </span>
          ))}
        </span>
        <span />
      </div>
      <ul className="divide-y divide-border">
        {WEEK_ORDER.map((weekday) => {
          const day = dayAt(weekday);
          const open = day.length > 0;
          const name = weekdayName(weekday);
          const problem = dayHoursProblem(day, availabilityChoices.maxRangesPerDay);
          const canAdd = day.length < availabilityChoices.maxRangesPerDay && nextRange(day, availabilityChoices) !== null;
          return (
            <li key={weekday} className="py-4 first:pt-1 last:pb-1">
              <div className="grid grid-cols-[3rem_minmax(0,1fr)_2.5rem] items-center gap-3 sm:grid-cols-[3rem_6.5rem_minmax(0,1fr)_2.5rem]">
                <Switch checked={open} onChange={(value) => toggle(weekday, value)} label={fillTemplate(labels.openDay, { day: name })} />
                <span className={cn("font-semibold", open ? "text-fg" : "text-muted")}>
                  <span className="sm:hidden">{name}</span>
                  <span className="hidden sm:inline">{weekdayName(weekday, "short")}</span>
                  {open ? null : <span className="block text-xs font-normal sm:hidden">{labels.closed}</span>}
                </span>
                <span className="hidden sm:block">{open ? <DayBar day={day} /> : <span className="text-sm text-muted">{labels.closed}</span>}</span>
                <button
                  type="button"
                  onClick={() => onCopy(weekday)}
                  disabled={!open || problem !== null}
                  title={labels.copy}
                  aria-label={`${labels.copy}: ${name}`}
                  className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:invisible"
                >
                  <Copy className="size-4" aria-hidden />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {open ? (
                  <m.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
                    className="mt-3 sm:pl-[calc(3rem+0.75rem)]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {day.map(([from, to], index) => (
                        <span key={index} className="inline-flex items-center gap-1 rounded-2xl border border-border bg-bg p-1 pr-1.5">
                          <TimeChoice label={`${name}: ${labels.from}`} value={from} invalid={problem !== null} onChange={(value) => setTime(weekday, index, 0, value)} />
                          <span className="text-muted" aria-hidden>
                            –
                          </span>
                          <TimeChoice label={`${name}: ${labels.to}`} value={to} invalid={problem !== null} onChange={(value) => setTime(weekday, index, 1, value)} />
                          <button
                            type="button"
                            onClick={() => removeRange(weekday, index)}
                            aria-label={`${labels.remove}: ${name} ${clockLabel(from)}–${clockLabel(to)}`}
                            className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </span>
                      ))}
                      {canAdd ? (
                        <button
                          type="button"
                          onClick={() => addRange(weekday)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <Plus className="size-4" aria-hidden />
                          {labels.add}
                        </button>
                      ) : null}
                    </div>
                    {problem ? (
                      <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                        {fillTemplate(labels.problems[problem], { count: availabilityChoices.maxRangesPerDay })}
                      </p>
                    ) : null}
                  </m.div>
                ) : null}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
