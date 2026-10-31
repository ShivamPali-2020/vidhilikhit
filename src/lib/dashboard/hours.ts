import type { AvailabilityChoices, OpenHours } from "@/types";

/**
 * Small helpers for the Availability page: clock times as "HH:MM" strings,
 * weekday names, and the dates of time off (all India time).
 */

/** Weekdays in the order the page lists them: Monday first, Sunday last (indexes are Sunday-first, as in the rules). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const OFFSET = "+05:30";

/** "HH:MM" → minutes after midnight. */
export const minutesOf = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** Minutes after midnight → "HH:MM". */
export const timeOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Every opening or closing time the page offers, `earliest` to `latest`. */
export const timeOptions = (choices: Pick<AvailabilityChoices, "earliest" | "latest" | "timeStepMinutes">): string[] => {
  const options: string[] = [];
  for (let minutes = minutesOf(choices.earliest); minutes <= minutesOf(choices.latest); minutes += choices.timeStepMinutes) {
    options.push(timeOf(minutes));
  }
  return options;
};

/** "17:30" → "5:30 pm". */
export const clockLabel = (time: string): string =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(`2001-01-01T${time}:00Z`));

/** A weekday's English name from its Sunday-first index ("Monday"), or the short form ("Mon"). */
export const weekdayName = (index: number, style: "long" | "short" = "long"): string =>
  // 7 January 2001 was a Sunday.
  new Intl.DateTimeFormat("en-IN", { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2001, 0, 7 + index)));

/**
 * Where to put another stretch of hours in a day: an hour after the last one
 * closes, three hours long (or what fits before `latest`); null when nothing fits.
 */
export const nextRange = (day: OpenHours, choices: Pick<AvailabilityChoices, "earliest" | "latest">): [string, string] | null => {
  const last = day.at(-1);
  const latest = minutesOf(choices.latest);
  const start = last ? minutesOf(last[1]) + 60 : Math.max(minutesOf(choices.earliest), 10 * 60);
  const end = Math.min(start + 180, latest);
  return end - start >= 30 ? [timeOf(start), timeOf(end)] : null;
};

/** The instant of an India date and clock time. */
export const istInstant = (date: string, time = "00:00"): string => new Date(`${date}T${time}:00${OFFSET}`).toISOString();

/** The India date ("YYYY-MM-DD") of an instant. */
export const istDate = (instant: string | number): string => new Date(new Date(instant).getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** The India clock time ("HH:MM") of an instant. */
export const istTime = (instant: string | number): string => new Date(new Date(instant).getTime() + 330 * 60_000).toISOString().slice(11, 16);

/** The day after an India date. */
export const nextDate = (date: string): string => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The last day an all-day entry covers (it ends at midnight after it). */
export const lastDateOf = (endsAt: string): string => istDate(Date.parse(endsAt) - 60_000);
