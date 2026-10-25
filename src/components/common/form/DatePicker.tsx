"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { i18nConfig } from "@/config/i18n.config";
import { formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { panelClass, pickerSelectClass, sheetBackdropClass, triggerClass } from "./styles";
import { usePopover } from "./use-popover";

type PickerLabels = UiDictionary["tools"]["form"]["picker"];

type DatePickerProps = {
  /** Id of the trigger button (the field's label points at it). */
  id: string;
  /** `YYYY-MM-DD`, or "" while nothing is chosen. */
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  labels: PickerLabels;
  /** Earliest and latest choosable dates, `YYYY-MM-DD`. */
  min?: string;
  max?: string;
  invalid?: boolean;
  /** Id of a hint or error line under the field. */
  describedBy?: string;
  /** Which edge of the field the panel lines up with. */
  align?: "start" | "end";
};

const pad = (n: number) => String(n).padStart(2, "0");
const toKey = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const parse = (key: string) => {
  const [year = 2000, month = 1, day = 1] = key.split("-").map(Number);
  return { year, month: month - 1, day };
};
/** Calendar arithmetic in UTC, so no time zone or daylight saving shift can move a day. */
const shift = (key: string, days: number) => {
  const { year, month, day } = parse(key);
  const date = new Date(Date.UTC(year, month, day + days));
  return toKey(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
const clamp = (key: string, min: string, max: string) => (key < min ? min : key > max ? max : key);
const todayKey = () => {
  const now = new Date();
  return toKey(now.getFullYear(), now.getMonth(), now.getDate());
};

/** Month names and Sunday-first weekday names in the page's language. */
const calendarNames = (locale: Locale) => {
  const intl = i18nConfig.settings[locale].intl;
  const month = new Intl.DateTimeFormat(intl, { month: "long", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(intl, { weekday: "short", timeZone: "UTC" });
  return {
    months: Array.from({ length: 12 }, (_, i) => month.format(new Date(Date.UTC(2001, i, 15)))),
    // 7 January 2001 was a Sunday; Indian calendars start the week on Sunday.
    weekdays: Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2001, 0, 7 + i)))),
  };
};

/** Arrow keys move a day or a week, Page Up/Down a month. */
const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * Date field with a calendar panel (the Panchang's day picker; birth dates use
 * `DateSelect`): month and year dropdowns, then a day grid. On phones the
 * panel is a bottom sheet with larger days, so it never opens off-screen.
 * Keyboard: arrows move, Page Up/Down change month, Enter chooses, Escape closes.
 */
export function DatePicker({
  id,
  value,
  onChange,
  locale,
  labels,
  min = "1800-01-01",
  max = "2100-12-31",
  invalid,
  describedBy,
  align = "start",
}: DatePickerProps) {
  const { open, setOpen, close, wrapperRef, triggerRef } = usePopover();
  const [view, setView] = useState({ year: 2000, month: 0 });
  const [focused, setFocused] = useState("");
  const [today, setToday] = useState("");
  const panelId = useId();
  const yearRef = useRef<HTMLSelectElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const names = useMemo(() => calendarNames(locale), [locale]);

  const minYear = parse(min).year;
  const maxYear = parse(max).year;

  const show = () => {
    const now = todayKey();
    const start = value || clamp(now, min, max);
    setToday(now);
    setView({ year: parse(start).year, month: parse(start).month });
    setFocused(start);
    // With a date chosen, focus lands on it; otherwise on the year, the usual first choice for a birth date.
    moveFocus.current = Boolean(value);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (moveFocus.current) {
        gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
        moveFocus.current = false;
      } else if (document.activeElement === triggerRef.current) {
        yearRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, focused, view, triggerRef]);

  const goTo = (year: number, month: number) => {
    const date = new Date(Date.UTC(year, month, 1));
    const next = { year: date.getUTCFullYear(), month: date.getUTCMonth() };
    if (next.year < minYear || next.year > maxYear) return;
    setView(next);
    // Keep the keyboard position inside the month on screen.
    setFocused(clamp(toKey(next.year, next.month, Math.min(parse(focused).day, daysInMonth(next.year, next.month))), min, max));
  };

  const choose = (key: string) => {
    onChange(key);
    close();
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    let next: string | null = null;
    if (step) next = shift(focused, step);
    else if (event.key === "PageUp" || event.key === "PageDown") {
      const { year, month, day } = parse(focused);
      const target = new Date(Date.UTC(year, month + (event.key === "PageUp" ? -1 : 1), 1));
      next = toKey(
        target.getUTCFullYear(),
        target.getUTCMonth(),
        Math.min(day, daysInMonth(target.getUTCFullYear(), target.getUTCMonth())),
      );
    }
    if (!next) return;
    event.preventDefault();
    next = clamp(next, min, max);
    const { year, month } = parse(next);
    setView({ year, month });
    setFocused(next);
    moveFocus.current = true;
  };

  const leading = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
  const days = Array.from({ length: daysInMonth(view.year, view.month) }, (_, i) => toKey(view.year, view.month, i + 1));
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i);
  // The one day reachable with Tab: the keyboard position, else the chosen day, else the 1st.
  const tabStop = days.includes(focused) ? focused : days.includes(value) ? value : days[0];

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={triggerClass}
      >
        <CalendarDays className="size-4 shrink-0 text-accent-ink" aria-hidden />
        <span className={cn("truncate", value ? "text-fg" : "text-muted/80")}>
          {value ? formatLongDate(value, locale) : labels.datePlaceholder}
        </span>
      </button>

      {open ? (
        <>
          {/* Phones: the panel is a bottom sheet over a dimmed page; a tap outside closes it. */}
          <div aria-hidden className={sheetBackdropClass} onClick={() => setOpen(false)} />
          <div
            id={panelId}
            role="dialog"
            aria-label={labels.chooseDate}
            className={cn(panelClass, align === "end" ? "sm:right-0" : "sm:left-0")}
          >
          <span aria-hidden className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-border sm:hidden" />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => goTo(view.year, view.month - 1)}
              aria-label={labels.previousMonth}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <div className="relative min-w-0 flex-1">
              <select
                aria-label={labels.month}
                value={view.month}
                onChange={(event) => goTo(view.year, Number(event.target.value))}
                className={pickerSelectClass}
              >
                {names.months.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            </div>
            <div className="relative w-[5.25rem] shrink-0">
              <select
                ref={yearRef}
                aria-label={labels.year}
                value={view.year}
                onChange={(event) => goTo(Number(event.target.value), view.month)}
                className={pickerSelectClass}
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            </div>
            <button
              type="button"
              onClick={() => goTo(view.year, view.month + 1)}
              aria-label={labels.nextMonth}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 text-center text-[0.7rem] font-medium uppercase tracking-wide text-muted">
            {names.weekdays.map((name) => (
              <span key={name} aria-hidden className="py-1">
                {name}
              </span>
            ))}
          </div>
          <div ref={gridRef} onKeyDown={onGridKeyDown} className="grid grid-cols-7 gap-y-0.5">
            {Array.from({ length: leading }, (_, i) => (
              <span key={`blank-${i}`} aria-hidden />
            ))}
            {days.map((key) => {
              const selected = key === value;
              const disabled = key < min || key > max;
              return (
                <button
                  key={key}
                  type="button"
                  data-date={key}
                  tabIndex={key === tabStop ? 0 : -1}
                  disabled={disabled}
                  onClick={() => choose(key)}
                  onFocus={() => setFocused(key)}
                  aria-label={formatLongDate(key, locale)}
                  aria-pressed={selected}
                  aria-current={key === today ? "date" : undefined}
                  className={cn(
                    "mx-auto grid size-11 place-items-center rounded-full text-base tabular-nums transition-colors sm:size-9 sm:text-sm",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    selected
                      ? "bg-primary font-semibold text-on-primary shadow-[0_6px_16px_-6px_rgb(var(--c-primary)/0.7)]"
                      : key === today
                        ? "font-semibold text-accent-ink ring-1 ring-inset ring-accent-ink/40 hover:bg-accent/15"
                        : "text-fg hover:bg-accent/15",
                    disabled && "cursor-not-allowed text-muted/40 hover:bg-transparent",
                  )}
                >
                  {parse(key).day}
                </button>
              );
            })}
          </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
