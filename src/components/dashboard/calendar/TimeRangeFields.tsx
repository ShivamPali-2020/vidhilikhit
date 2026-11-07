"use client";

import { useId } from "react";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { sessionLength } from "@/config/booking.config";
import { clockOf, istDateOf, rangeFromFields } from "@/lib/calendar/calendar";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { ChoiceChips } from "../ui/controls";
import type { CalendarLabels } from "./parts";

/** What the fields hold: an IST date and two clock times ("HH:MM"). */
export type RangeDraft = { date: string; start: string; end: string };

type EditLabels = CalendarLabels["edit"];

/** The fields for a stretch of time. */
export const draftOf = (start: number | string, end: number | string): RangeDraft => ({ date: istDateOf(start), start: clockOf(start), end: clockOf(end) });

/** "45 min", "1 h", "1 h 30 min". */
export const lengthLabel = (minutes: number, labels: EditLabels): string => {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return fillTemplate(labels.minutes, { count: rest });
  return rest === 0 ? fillTemplate(labels.hours, { count: hours }) : fillTemplate(labels.hoursMinutes, { hours, minutes: rest });
};

/**
 * What's wrong with a new time, in words (null when it's fine): too short,
 * too long (`maxMinutes`), or already past (the start, unless it's kept
 * because the session is running; the end always).
 */
export const rangeProblem = (range: { start: number; end: number }, now: number, labels: EditLabels, options: { keepStart?: boolean; maxMinutes?: number } = {}): string | null => {
  const minutes = (range.end - range.start) / 60_000;
  const max = options.maxMinutes ?? sessionLength.maxMinutes;
  if (minutes < sessionLength.minMinutes) return fillTemplate(labels.tooShort, { count: sessionLength.minMinutes });
  if (minutes > max) return fillTemplate(labels.tooLong, { count: max / 60 });
  if ((!options.keepStart && range.start <= now) || range.end <= now) return labels.past;
  return null;
};

/**
 * A date, a start and an end (IST, every 5 minutes), with quick lengths and
 * the length in words. An end before the start is the next day. With
 * `keepStart` (a session already running) only the end can change.
 */
export function TimeRangeFields({
  value,
  onChange,
  labels,
  keepStart = false,
  lengths = [],
  minDate,
}: {
  value: RangeDraft;
  onChange: (next: RangeDraft) => void;
  labels: EditLabels;
  keepStart?: boolean;
  /** Quick lengths, in minutes (they set the end). */
  lengths?: readonly number[];
  minDate?: string;
}) {
  const id = useId();
  const range = rangeFromFields(value.date, value.start, value.end);
  const minutes = range ? Math.round((range.end - range.start) / 60_000) : null;
  const nextDay = range ? istDateOf(range.end - 1) !== value.date : false;

  return (
    <div className="space-y-3">
      {/* The date on its own row: the browser's date and time fields don't shrink much, and the sheet is narrow. */}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 min-w-0">
          <label htmlFor={`${id}-date`} className={labelClass}>
            {labels.date}
          </label>
          <input
            id={`${id}-date`}
            type="date"
            min={minDate}
            disabled={keepStart}
            value={value.date}
            onChange={(event) => onChange({ ...value, date: event.target.value })}
            className={cn(fieldClass, "min-w-0 disabled:opacity-60 dark:[color-scheme:dark]")}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-start`} className={labelClass}>
            {labels.start}
          </label>
          <input
            id={`${id}-start`}
            type="time"
            step={300}
            disabled={keepStart}
            value={value.start}
            onChange={(event) => {
              // The length stays when the start moves, like Google Calendar.
              const before = rangeFromFields(value.date, value.start, value.end);
              const after = rangeFromFields(value.date, event.target.value, value.end);
              onChange(before && after ? { ...value, start: event.target.value, end: clockOf(after.start + (before.end - before.start)) } : { ...value, start: event.target.value });
            }}
            className={cn(fieldClass, "min-w-0 disabled:opacity-60 dark:[color-scheme:dark]")}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-end`} className={labelClass}>
            {labels.end}
          </label>
          <input
            id={`${id}-end`}
            type="time"
            step={300}
            value={value.end}
            onChange={(event) => onChange({ ...value, end: event.target.value })}
            className={cn(fieldClass, "min-w-0 dark:[color-scheme:dark]")}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {lengths.length > 0 && range ? (
          <ChoiceChips
            label={labels.length}
            value={minutes ?? 0}
            onChange={(length) => onChange({ ...value, end: clockOf(range.start + length * 60_000) })}
            choices={lengths.map((length) => ({ value: length, label: lengthLabel(length, labels) }))}
          />
        ) : null}
        {minutes !== null ? (
          <p className="text-sm text-muted">
            {labels.length}: <span className="font-semibold text-fg">{lengthLabel(minutes, labels)}</span>
            {nextDay ? ` · ${labels.nextDay}` : ""}
          </p>
        ) : null}
      </div>
    </div>
  );
}
