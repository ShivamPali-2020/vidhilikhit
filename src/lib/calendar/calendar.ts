import { addDays } from "@/lib/booking-rules/slots";
import type { BookingStatus, CalendarBooking, CalendarView } from "@/types";

/**
 * The Calendar page's arithmetic (docs/dashboard/SKILL.md → Calendar): which
 * dates a view shows, what goes in a day's column (requests for the same
 * time stacked into one card), side-by-side lanes for overlapping items, and
 * snapping a tap or a drag to the time grid. Days are India's (IST), like the
 * rest of the dashboard. Pure, so it's tested.
 */

const MINUTE = 60_000;
const IST_OFFSET = 330 * MINUTE;

/** The IST date ("YYYY-MM-DD") of an instant. */
export const istDateOf = (instant: number | string): string => new Date(new Date(instant).getTime() + IST_OFFSET).toISOString().slice(0, 10);

/** When an IST date begins. */
export const dayStartOf = (date: string): number => Date.parse(`${date}T00:00:00Z`) - IST_OFFSET;

/** Minutes from the start of an IST date to an instant (negative before it, over 1440 after). */
export const minuteOfDay = (instant: number | string, date: string): number => (new Date(instant).getTime() - dayStartOf(date)) / MINUTE;

/** The instant at a minute of an IST date. */
export const instantAt = (date: string, minutes: number): number => dayStartOf(date) + minutes * MINUTE;

/** The Monday of a date's week. */
export const weekStart = (date: string): string => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** The first day of a date's month. */
const monthStart = (date: string): string => `${date.slice(0, 7)}-01`;

/** How many days the Schedule view lists at once. */
export const SCHEDULE_DAYS = 14;

/** The dates a view shows: a day, three days, a week (Monday first), a month's six weeks, or the next two weeks' schedule. */
export const viewDates = (view: CalendarView, anchor: string): string[] => {
  const run = (first: string, count: number) => Array.from({ length: count }, (_, index) => addDays(first, index));
  switch (view) {
    case "day":
      return [anchor];
    case "three":
      return run(anchor, 3);
    case "week":
      return run(weekStart(anchor), 7);
    case "month":
      return run(weekStart(monthStart(anchor)), 42);
    case "schedule":
      return run(anchor, SCHEDULE_DAYS);
  }
};

/** The anchor one step on (`direction` 1) or back (-1): a day, three days, a week, a month, two weeks. */
export const stepAnchor = (view: CalendarView, anchor: string, direction: 1 | -1): string => {
  if (view === "month") {
    const [year, month] = anchor.split("-").map(Number) as [number, number];
    const next = new Date(Date.UTC(year, month - 1 + direction, 1));
    return next.toISOString().slice(0, 10);
  }
  const days = { day: 1, three: 3, week: 7, schedule: SCHEDULE_DAYS }[view];
  return addDays(anchor, days * direction);
};

/** The stretch of time a list of dates covers, as ISO instants (for loading it). */
export const rangeOf = (dates: readonly string[]): { from: string; to: string } => ({
  from: new Date(dayStartOf(dates[0] ?? "1970-01-01")).toISOString(),
  to: new Date(dayStartOf(addDays(dates.at(-1) ?? "1970-01-01", 1))).toISOString(),
});

/** Bookings that no longer hold a time (shown only when "Cancelled" is switched on). */
const CLOSED: readonly BookingStatus[] = ["declined", "cancelled", "refund_pending", "refunded", "expired"];

/** Whether a booking shows: closed ones only when asked for. */
export const isShown = (booking: CalendarBooking, showClosed: boolean): boolean => showClosed || !CLOSED.includes(booking.status);

/** Whether a booking is closed (declined, cancelled, refunded, not paid in time). */
export const isClosed = (booking: CalendarBooking): boolean => CLOSED.includes(booking.status);

/** Whether two bookings' times overlap, the gap after each included. */
const overlaps = (a: CalendarBooking, b: CalendarBooking) => Date.parse(a.startsAt) < Date.parse(b.busyUntil) && Date.parse(b.startsAt) < Date.parse(a.busyUntil);

/** Something in a day's column: a booking, or requests for the same time stacked as one card. */
export type DayItem =
  | { kind: "booking"; id: string; start: number; end: number; booking: CalendarBooking }
  | {
      kind: "stack";
      id: string;
      start: number;
      end: number;
      /** Soonest deadline first. */
      requests: CalendarBooking[];
      /** A confirmed session already in that time: the requests can only go to another time. */
      takenBy: CalendarBooking | null;
    };

/**
 * A day's column: its bookings, with requests whose times overlap each other
 * gathered into one stack (a lone request stays a card of its own), and the
 * confirmed session that took the time, if any. `all` is every booking
 * loaded (a session the day before can still overlap).
 */
export const dayItems = (all: readonly CalendarBooking[], date: string, showClosed: boolean): DayItem[] => {
  const dayStart = dayStartOf(date);
  const dayEnd = dayStart + 1440 * MINUTE;
  const inDay = all.filter((booking) => isShown(booking, showClosed) && Date.parse(booking.startsAt) < dayEnd && Date.parse(booking.endsAt) > dayStart);
  const confirmed = all.filter((booking) => booking.status === "confirmed");

  const requests = inDay.filter((booking) => booking.status === "awaiting_approval").sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const clusters: CalendarBooking[][] = [];
  for (const request of requests) {
    const last = clusters.at(-1);
    if (last && last.some((other) => overlaps(other, request))) last.push(request);
    else clusters.push([request]);
  }

  const items: DayItem[] = inDay
    .filter((booking) => booking.status !== "awaiting_approval")
    .map((booking) => ({ kind: "booking" as const, id: booking.id, start: Date.parse(booking.startsAt), end: Date.parse(booking.endsAt), booking }));
  for (const cluster of clusters) {
    const start = Math.min(...cluster.map((booking) => Date.parse(booking.startsAt)));
    const end = Math.max(...cluster.map((booking) => Date.parse(booking.endsAt)));
    const takenBy = confirmed.find((session) => cluster.some((request) => overlaps(request, session))) ?? null;
    if (cluster.length === 1 && !takenBy) {
      const [booking] = cluster as [CalendarBooking];
      items.push({ kind: "booking", id: booking.id, start, end, booking });
      continue;
    }
    const byDeadline = [...cluster].sort((a, b) => Date.parse(a.confirmBy ?? a.startsAt) - Date.parse(b.confirmBy ?? b.startsAt));
    items.push({ kind: "stack", id: `stack-${byDeadline.map((booking) => booking.id).join("-")}`, start, end, requests: byDeadline, takenBy });
  }
  return items.sort((a, b) => a.start - b.start || b.end - a.end);
};

/** An item placed in a column: which lane of how many (overlapping items sit side by side). */
export type Placed<T> = T & { lane: number; lanes: number };

/**
 * Side-by-side lanes for overlapping items, like Google Calendar: items that
 * overlap (directly or through others) share a group; each takes the first
 * lane free at its start, and the group's width is split between its lanes.
 */
export const layoutLanes = <T extends { start: number; end: number }>(items: readonly T[]): Placed<T>[] => {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let groupEnd = -Infinity;
  const close = () => {
    const lanes = Math.max(1, ...group.map((item) => item.lane + 1));
    for (const item of group) item.lanes = lanes;
    group = [];
  };
  for (const item of sorted) {
    if (item.start >= groupEnd) {
      close();
      groupEnd = -Infinity;
    }
    const busy = new Set(group.filter((other) => other.end > item.start).map((other) => other.lane));
    let lane = 0;
    while (busy.has(lane)) lane += 1;
    const entry = { ...item, lane, lanes: 1 };
    group.push(entry);
    placed.push(entry);
    groupEnd = Math.max(groupEnd, item.end);
  }
  close();
  return placed;
};

/** A minute of the day rounded to the nearest step (a tap or a drop on the grid). */
export const snapMinutes = (minutes: number, step: number): number => Math.round(minutes / step) * step;

/** What a day holds, for the month view's dots: sessions (held times), waiting requests. */
export const daySummary = (all: readonly CalendarBooking[], date: string): { sessions: number; requests: number } => {
  const dayStart = dayStartOf(date);
  const dayEnd = dayStart + 1440 * MINUTE;
  const inDay = all.filter((booking) => Date.parse(booking.startsAt) < dayEnd && Date.parse(booking.startsAt) >= dayStart);
  return {
    sessions: inDay.filter((booking) => booking.status === "confirmed" || booking.status === "completed" || booking.status === "no_show" || booking.status === "held").length,
    requests: inDay.filter((booking) => booking.status === "awaiting_approval").length,
  };
};

/** The part of a stretch of time inside a day, in minutes from its start (null when it misses the day). */
export const clipToDay = (start: number, end: number, date: string): { from: number; to: number } | null => {
  const from = Math.max(0, minuteOfDay(start, date));
  const to = Math.min(1440, minuteOfDay(end, date));
  return to > from ? { from, to } : null;
};

/** The IST clock time ("HH:MM") of an instant. */
export const clockOf = (instant: number | string): string => new Date(new Date(instant).getTime() + IST_OFFSET).toISOString().slice(11, 16);

/**
 * A date and two clock times (IST), as typed in the dashboard, as instants;
 * an end at or before the start is on the next day (like Google Calendar).
 * Null while a field is empty or half typed.
 */
export const rangeFromFields = (date: string, start: string, end: string): { start: number; end: number } | null => {
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const from = clock.exec(start);
  const to = clock.exec(end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !from || !to) return null;
  const startAt = instantAt(date, Number(from[1]) * 60 + Number(from[2]));
  const endAt = instantAt(date, Number(to[1]) * 60 + Number(to[2]));
  return { start: startAt, end: endAt > startAt ? endAt : endAt + 1440 * MINUTE };
};

/**
 * The confirmed session a booking would clash with at a new time (the gap
 * after each kept), other than itself; null when the time is clear. The
 * backend checks the same.
 */
export const clashFor = (all: readonly CalendarBooking[], booking: CalendarBooking, start: number, end: number): CalendarBooking | null => {
  const gap = Date.parse(booking.busyUntil) - Date.parse(booking.endsAt);
  return all.find((other) => other.id !== booking.id && other.status === "confirmed" && Date.parse(other.startsAt) < end + gap && Date.parse(other.busyUntil) > start) ?? null;
};
