import type { BookingRules } from "../../types/booking.ts";

/**
 * Open booking times. Pure and self-contained (relative imports only): the
 * booking page and the backend run the same code, so the backend accepts
 * exactly the times the page offered.
 */

const MINUTE = 60_000;

/** A busy stretch, in milliseconds since 1970: an existing booking (with its gap) or a Google Calendar event. */
export type BusyInterval = { start: number; end: number };

/** One day's open start times. */
export type DayOpenings = {
  /** Local date, "YYYY-MM-DD". */
  date: string;
  /** Start times, ISO 8601 (UTC). */
  slots: string[];
};

/** "YYYY-MM-DD" in the booking time zone for an instant. */
export const localDate = (instant: number, rules: Pick<BookingRules, "utcOffsetMinutes">): string =>
  new Date(instant + rules.utcOffsetMinutes * MINUTE).toISOString().slice(0, 10);

/** The day `days` after a local date. */
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 1440 * MINUTE).toISOString().slice(0, 10);

/** The instant of a local date and "HH:MM". */
const localTime = (date: string, time: string, rules: Pick<BookingRules, "utcOffsetMinutes">): number =>
  Date.parse(`${date}T${time}:00Z`) - rules.utcOffsetMinutes * MINUTE;

type SlotQuery = {
  rules: BookingRules;
  durationMinutes: number;
  now: number;
  busy: readonly BusyInterval[];
  /** Extra open stretches beyond the weekly hours ("Available" events in Google Calendar). */
  open?: readonly BusyInterval[];
};

/** The stretches a day is open: its weekly hours, plus any extra open stretch within the day. */
const openStretches = (date: string, rules: BookingRules, extra: readonly BusyInterval[]): BusyInterval[] => {
  const dayStart = localTime(date, "00:00", rules);
  const dayEnd = dayStart + 1440 * MINUTE;
  return [
    ...(rules.hours[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? []).map(([open, close]) => ({ start: localTime(date, open, rules), end: localTime(date, close, rules) })),
    ...extra.filter((stretch) => stretch.start < dayEnd && stretch.end > dayStart).map((stretch) => ({ start: Math.max(stretch.start, dayStart), end: Math.min(stretch.end, dayEnd) })),
  ];
};

/**
 * Every open start time from today to `maxDaysAhead` days ahead, one entry per
 * day (closed days have no slots). A day is open in its weekly hours and in
 * any extra open stretch; starts step from each stretch's start. A start is
 * open when the session fits before the stretch closes, it is at least
 * `minNoticeMinutes` away, and the session plus its gap touches nothing busy.
 */
export const openSlots = ({ rules, durationMinutes, now, busy, open = [] }: SlotQuery): DayOpenings[] => {
  const today = localDate(now, rules);
  const earliest = now + rules.minNoticeMinutes * MINUTE;
  const days: DayOpenings[] = [];
  for (let offset = 0; offset <= rules.maxDaysAhead; offset += 1) {
    const date = addDays(today, offset);
    const starts = new Set<number>();
    for (const stretch of openStretches(date, rules, open)) {
      for (let start = stretch.start; start + durationMinutes * MINUTE <= stretch.end; start += rules.stepMinutes * MINUTE) {
        if (start < earliest) continue;
        const blockedUntil = start + (durationMinutes + rules.gapMinutes) * MINUTE;
        if (busy.some((interval) => interval.start < blockedUntil && interval.end > start)) continue;
        starts.add(start);
      }
    }
    days.push({ date, slots: [...starts].sort((a, b) => a - b).map((start) => new Date(start).toISOString()) });
  }
  return days;
};

/** Whether `startsAt` is one of the open times right now. */
export const isOpenSlot = (query: SlotQuery, startsAt: string): boolean => {
  const wanted = Date.parse(startsAt);
  return openSlots(query).some((day) => day.slots.some((slot) => Date.parse(slot) === wanted));
};

/** When the booking range starts and ends (for asking Google which times are busy). */
export const bookingWindow = (rules: BookingRules, now: number): { from: number; to: number } => {
  const lastDay = addDays(localDate(now, rules), rules.maxDaysAhead + 1);
  return { from: now, to: localTime(lastDay, "00:00", rules) };
};
