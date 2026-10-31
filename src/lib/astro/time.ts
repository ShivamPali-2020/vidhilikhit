/**
 * Wall-clock time ↔ UTC for any IANA time zone, using the browser's own
 * time-zone database (`Intl`). It carries each zone's history, so a 1942
 * birth in India gets wartime +6:30 and an old New York birth gets its DST.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
};

/** Local calendar fields of an instant in a time zone. */
export type LocalParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/** The wall-clock reading of `instant` in `timeZone`. */
export const localParts = (instant: Date, timeZone: string): LocalParts => {
  const parts: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: (parts.hour ?? 0) % 24,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
};

/** True when the browser knows this IANA zone name. */
export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
};

/** Offset of `timeZone` from UTC at `instant`, in seconds (old local mean times are not whole minutes). */
export const utcOffsetSeconds = (instant: Date, timeZone: string): number => {
  const whole = new Date(Math.floor(instant.getTime() / 1000) * 1000);
  const p = localParts(whole, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - whole.getTime()) / 1000);
};

/**
 * The UTC instant at which clocks in `timeZone` read `date` `time`.
 * Two passes settle the offset across DST changes; a time inside a DST gap
 * resolves to the offset after the change, as most software does.
 */
export const zonedTimeToUtc = (date: string, time: string, timeZone: string): Date => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wall - utcOffsetSeconds(new Date(wall), timeZone) * 1000;
  instant = wall - utcOffsetSeconds(new Date(instant), timeZone) * 1000;
  return new Date(instant);
};

/** `"YYYY-MM-DD"` of an instant in a time zone. */
export const localDateKey = (instant: Date, timeZone: string): string => {
  const p = localParts(instant, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
};

/** `"YYYY-MM-DD"` of an instant on this device's own calendar (a PDF's "generated on" date). */
export const deviceDateKey = (instant: Date): string =>
  localDateKey(instant, Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Adds whole days to a `"YYYY-MM-DD"` date. */
export const addDays = (date: string, days: number): string => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

/** Weekday of a `"YYYY-MM-DD"` date, 0 = Sunday. */
export const weekdayOf = (date: string): number => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};
