/**
 * Insights' Monday email (docs/dashboard/SKILL.md → Insights → The Monday
 * email): the week the database adds up (`insights_weekly()`), and what the
 * rules in `src/lib/insights/weekly.ts` make of it. Relative imports only:
 * the backend bundles this file.
 */

/** The Monday email's languages. */
export type WeeklyLocale = "en" | "hi" | "mr";

/** A week's headline numbers (money in paise). */
export type WeeklyParts = { bookings: number; money: number; visitors: number; newClients: number };

/** What `insights_weekly(from, to)` returns. */
export type WeeklyInsights = {
  /** Visitors counted from the visits themselves (each once), not the daily totals. */
  exact: boolean;
  now: WeeklyParts;
  before: WeeklyParts;
  /** Beat each of the last 52 weeks (with at least 8 of them). */
  best: { bookings: boolean; money: boolean };
  /** Top 3 by bookings, not `direct`. */
  sources: { key: string; bookings: number }[];
  /** Top 3 by new clients won. */
  offers: { name: string; code: string | null; uses: number; newClients: number }[];
  /** Failed tries this week; the median of the 8 weeks before. */
  failures: { week: number; usual: number };
  /** Drifting clients at the week's end and its start. */
  drifting: { now: number; before: number };
  /** As they stand now. */
  todo: { requests: number; refunds: number; interested: number; ending: number; drifting: number };
};

/** The four numbers, in the email's order. */
export type WeeklyMetric = keyof WeeklyParts;

/** One finding, without words: the copy (per language) turns it into a sentence. */
export type WeeklyFinding =
  | { key: "up" | "down"; metric: WeeklyMetric; now: number; before: number; percent: number }
  | { key: "bestBookings"; count: number }
  | { key: "bestMoney"; paise: number }
  | { key: "source"; source: string; count: number }
  | { key: "offer"; name: string; code: string | null; count: number }
  | { key: "failures"; count: number; usual: number }
  | { key: "drifting"; now: number; more: number };

/** A to-do line: what, how many, and where it's handled. */
export type WeeklyTodo = { key: keyof WeeklyInsights["todo"]; count: number; path: string };

/** A week, Monday to Monday, India time. */
export type WeeklyRange = {
  /** Its Monday, as an India date ("2026-12-14"). */
  monday: string;
  /** Its Sunday, as an India date. */
  sunday: string;
  /** Monday 00:00 IST and the next Monday 00:00 IST, as instants. */
  from: string;
  to: string;
};
