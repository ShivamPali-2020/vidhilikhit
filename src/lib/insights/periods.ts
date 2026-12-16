/**
 * Insights' periods (docs/dashboard/SKILL.md → Insights), in India time: what
 * each choice covers, what it's compared with, and how its charts are split
 * (days, weeks from Monday, or months, as the database's `insights_bucket()`
 * splits them). Pure, so it's tested.
 */

export const PERIODS = ["month", "lastMonth", "90d", "year", "12m", "custom"] as const;
export type PeriodKey = (typeof PERIODS)[number];
export type BucketUnit = "day" | "week" | "month";

export type InsightsRange = {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  unit: BucketUnit;
};

const IST_MS = 330 * 60_000;
const DAY = 86_400_000;

/** An India calendar date (YYYY-MM-DD) for a moment. */
export const istDay = (at: number): string => new Date(at + IST_MS).toISOString().slice(0, 10);

/** Midnight India time at the start of a date (YYYY-MM-DD), as a moment. */
export const istStart = (day: string): number => Date.parse(`${day}T00:00:00.000Z`) - IST_MS;

const parts = (day: string) => day.split("-").map(Number) as [number, number, number];
const dayOf = (year: number, month: number, date = 1) => new Date(Date.UTC(year, month - 1, date)).toISOString().slice(0, 10);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
const addMonths = (day: string, months: number) => {
  const [year, month, date] = parts(day);
  return dayOf(year, month + months, date);
};

/** How a period's charts are split: days up to about six weeks, weeks up to about four months, then months. */
export const unitFor = (from: number, to: number): BucketUnit => {
  const days = (to - from) / DAY;
  return days <= 45 ? "day" : days <= 125 ? "week" : "month";
};

const range = (from: number, to: number, prevFrom: number, prevTo: number): InsightsRange => ({
  from: new Date(from).toISOString(),
  to: new Date(to).toISOString(),
  prevFrom: new Date(prevFrom).toISOString(),
  prevTo: new Date(prevTo).toISOString(),
  unit: unitFor(from, to),
});

/**
 * A period up to now (or a finished one) and the one it's compared with: the
 * same stretch just before it (this month so far vs the same days of last
 * month, so a half month is never compared with a whole one). `custom`: from
 * and to are India dates, both days included.
 */
export const periodRange = (key: PeriodKey, now: number, custom?: { from: string; to: string }): InsightsRange => {
  const today = istDay(now);
  const [year, month] = parts(today);
  const thisMonth = dayOf(year, month);
  switch (key) {
    case "month": {
      const from = istStart(thisMonth);
      const prevFrom = istStart(addMonths(thisMonth, -1));
      return range(from, now, prevFrom, Math.min(prevFrom + (now - from), from));
    }
    case "lastMonth": {
      const from = istStart(addMonths(thisMonth, -1));
      return range(from, istStart(thisMonth), istStart(addMonths(thisMonth, -2)), from);
    }
    case "90d": {
      const from = istStart(addDays(today, -89));
      return range(from, now, from - 90 * DAY, from);
    }
    case "year": {
      // India's financial year: 1 April to 31 March.
      const startYear = month >= 4 ? year : year - 1;
      const from = istStart(dayOf(startYear, 4));
      const prevFrom = istStart(dayOf(startYear - 1, 4));
      return range(from, now, prevFrom, Math.min(prevFrom + (now - from), from));
    }
    case "12m": {
      const from = istStart(addMonths(thisMonth, -11));
      const prevFrom = istStart(addMonths(thisMonth, -23));
      return range(from, now, prevFrom, from);
    }
    case "custom": {
      // Dates typed the wrong way round are swapped; a missing one is today.
      const [first, last] = [custom?.from || today, custom?.to || today].sort() as [string, string];
      const from = istStart(first);
      const to = Math.min(istStart(addDays(last, 1)), istStart(addDays(first, 731)));
      return range(from, to, from - (to - from), from);
    }
  }
};

/** Every chart bucket of a range (India dates, as the database names them), so empty ones show as zero. */
export const bucketsOf = (range: Pick<InsightsRange, "from" | "to" | "unit">): string[] => {
  const first = istDay(Date.parse(range.from));
  const last = istDay(Date.parse(range.to) - 1);
  let at = first;
  if (range.unit === "week") {
    const weekday = (new Date(`${first}T00:00:00.000Z`).getUTCDay() + 6) % 7;
    at = addDays(first, -weekday);
  } else if (range.unit === "month") {
    const [year, month] = parts(first);
    at = dayOf(year, month);
  }
  const out: string[] = [];
  while (at <= last && out.length < 800) {
    out.push(at);
    at = range.unit === "day" ? addDays(at, 1) : range.unit === "week" ? addDays(at, 7) : addMonths(at, 1);
  }
  return out;
};

/** A bucket's short label: "3 Dec", "Week of 1 Dec" is left to the caller; months as "Dec 2026". */
export const bucketLabel = (bucket: string, unit: BucketUnit): string => {
  const date = new Date(`${bucket}T00:00:00.000Z`);
  return unit === "month"
    ? new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date)
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
};

/** The change from before as a whole percentage; null when there was nothing before. */
export const change = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
