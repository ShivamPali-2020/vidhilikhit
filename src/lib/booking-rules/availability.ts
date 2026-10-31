import type { AvailabilitySettings, BookingRules, OpenHours } from "../../types/booking.ts";
import type { BusyInterval } from "./slots.ts";

/**
 * The dashboard's availability settings (`public.availability`) and time off
 * (`public.time_off`), checked the way the database checks them. Pure and
 * self-contained (relative imports only), so the backend and the dashboard
 * read the same rules.
 */

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The row's columns, as PostgREST returns them. */
export type AvailabilityRow = {
  hours: unknown;
  gap_minutes: number;
  step_minutes: number;
  min_notice_minutes: number;
  max_days_ahead: number;
};

/** What's wrong with one day's hours, or null when they're fine. */
export type DayHoursProblem = "time" | "order" | "overlap" | "many";

/** Checks one weekday's hours: real times, each opening before it closes, in order, not overlapping, at most six. */
export const dayHoursProblem = (day: OpenHours, maxRanges = 6): DayHoursProblem | null => {
  if (day.length > maxRanges) return "many";
  let previousClose = "";
  for (const [open, close] of day) {
    if (!TIME.test(open) || !TIME.test(close)) return "time";
    if (open >= close) return "order";
    if (open < previousClose) return "overlap";
    previousClose = close;
  }
  return null;
};

/** Seven weekdays (Sunday first) of valid hours, as `public.valid_hours()` requires. */
export const validHours = (hours: unknown): hours is BookingRules["hours"] =>
  Array.isArray(hours) &&
  hours.length === 7 &&
  hours.every(
    (day: unknown) =>
      Array.isArray(day) &&
      day.every((pair: unknown) => Array.isArray(pair) && pair.length === 2 && pair.every((time) => typeof time === "string")) &&
      dayHoursProblem(day as OpenHours) === null,
  );

const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** The saved settings from the database row, or null when there is none or it doesn't make sense. */
export const settingsFromRow = (row: Partial<AvailabilityRow> | null | undefined): AvailabilitySettings | null => {
  if (!row) return null;
  const { hours, gap_minutes, step_minutes, min_notice_minutes, max_days_ahead } = row;
  if (
    !validHours(hours) ||
    !between(gap_minutes, 0, 120) ||
    ![15, 20, 30, 45, 60].includes(step_minutes ?? 0) ||
    !between(min_notice_minutes, 0, 20160) ||
    !between(max_days_ahead, 1, 180)
  ) {
    return null;
  }
  return {
    hours,
    gapMinutes: gap_minutes,
    stepMinutes: step_minutes as number,
    minNoticeMinutes: min_notice_minutes,
    maxDaysAhead: max_days_ahead,
  };
};

/** Settings as the database row stores them. */
export const rowFromSettings = (settings: AvailabilitySettings): AvailabilityRow => ({
  hours: settings.hours,
  gap_minutes: settings.gapMinutes,
  step_minutes: settings.stepMinutes,
  min_notice_minutes: settings.minNoticeMinutes,
  max_days_ahead: settings.maxDaysAhead,
});

/** The editable part of a set of rules. */
export const settingsOf = (rules: BookingRules): AvailabilitySettings => ({
  hours: rules.hours,
  gapMinutes: rules.gapMinutes,
  stepMinutes: rules.stepMinutes,
  minNoticeMinutes: rules.minNoticeMinutes,
  maxDaysAhead: rules.maxDaysAhead,
});

/** The rules with the saved settings laid over them (unchanged when there are none). */
export const withSettings = (rules: BookingRules, settings: AvailabilitySettings | null): BookingRules =>
  settings ? { ...rules, ...settings } : rules;

/** Time off as busy stretches for `openSlots`. */
export const timeOffBusy = (entries: readonly { startsAt: string; endsAt: string }[]): BusyInterval[] =>
  entries.map((entry) => ({ start: Date.parse(entry.startsAt), end: Date.parse(entry.endsAt) }));
