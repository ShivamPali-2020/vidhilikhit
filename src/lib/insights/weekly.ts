import type { WeeklyFinding, WeeklyInsights, WeeklyMetric, WeeklyRange, WeeklyTodo } from "../../types/weekly.ts";

/**
 * The Monday email's rules (docs/dashboard/SKILL.md → Insights → The Monday
 * email): which week it's about, when it's due, its top findings and its
 * to-dos. Fixed rules, never AI; each finding says only what the week's
 * numbers show, and thin weeks give fewer (or none). Pure, so it's tested.
 * Relative imports only: the backend bundles this file.
 */

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
/** The hour (India time) on Monday from which the email goes. */
export const WEEKLY_HOUR = 8;
/** How many findings the email shows at most. */
export const WEEKLY_FINDINGS = 3;
/** The numbers, in the email's order. */
export const WEEKLY_METRICS: readonly WeeklyMetric[] = ["bookings", "money", "newClients", "visitors"];
/** A number "moved" when it changed by at least this share, and at least `MOVE_MIN` (money: ₹1,000). */
const MOVE_SHARE = 0.25;
const MOVE_MIN: Record<WeeklyMetric, number> = { bookings: 3, money: 100_000, newClients: 3, visitors: 3 };

const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The India week before the one `now` is in (Monday to Sunday), with its instants. */
export const lastWeek = (now: number): WeeklyRange => {
  const local = now + IST_OFFSET_MS;
  const today = Math.floor(local / DAY_MS) * DAY_MS;
  // getUTCDay on the India date: 0 Sunday … 6 Saturday; Monday-based offset.
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  const monday = today - (sinceMonday + 7) * DAY_MS;
  return {
    monday: isoDay(monday),
    sunday: isoDay(monday + 6 * DAY_MS),
    from: new Date(monday - IST_OFFSET_MS).toISOString(),
    to: new Date(monday + 7 * DAY_MS - IST_OFFSET_MS).toISOString(),
  };
};

/** Monday, from 8:00 India time to midnight: the Monday email is due (once a week per owner). */
export const weeklyDue = (now: number): boolean => {
  const local = new Date(now + IST_OFFSET_MS);
  return local.getUTCDay() === 1 && local.getUTCHours() >= WEEKLY_HOUR;
};

/** Nothing booked, no money, no visitors: the email says it was a quiet week instead. */
export const quietWeek = (week: WeeklyInsights): boolean => WEEKLY_METRICS.every((metric) => week.now[metric] === 0);

/** The change of one number, as a whole percentage (null when there was nothing before). */
export const changePercent = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

type Scored = { finding: WeeklyFinding; score: number };

/** The number that moved most (up or down) against the week before, if any moved enough; `said` rises are already a best week. */
const biggestMove = (week: WeeklyInsights, said: readonly WeeklyMetric[]): Scored | null => {
  let best: Scored | null = null;
  for (const metric of WEEKLY_METRICS) {
    const now = week.now[metric];
    const before = week.before[metric];
    const percent = changePercent(now, before);
    if (percent === null || Math.abs(now - before) < MOVE_MIN[metric] || Math.abs(percent) < MOVE_SHARE * 100) continue;
    const up = percent > 0;
    if (up && said.includes(metric)) continue;
    const score = (up ? 50 : 48) + Math.min(Math.abs(percent), 200) / 10;
    if (!best || score > best.score) best = { finding: { key: up ? "up" : "down", metric, now, before, percent: Math.abs(percent) }, score };
  }
  return best;
};

/**
 * The week's top findings, best first: a best week (money, bookings),
 * payment failures well above usual, the offer that won most new clients
 * (2 or more), the number that moved most, the source that brought most
 * bookings (2 or more), and more clients drifting (2 or more).
 */
export const weeklyFindings = (week: WeeklyInsights, limit = WEEKLY_FINDINGS): WeeklyFinding[] => {
  const scored: Scored[] = [];
  if (week.best.money) scored.push({ finding: { key: "bestMoney", paise: week.now.money }, score: 95 });
  if (week.best.bookings) scored.push({ finding: { key: "bestBookings", count: week.now.bookings }, score: 90 });
  if (week.failures.week >= 3 && week.failures.week >= 2 * week.failures.usual) {
    scored.push({ finding: { key: "failures", count: week.failures.week, usual: week.failures.usual }, score: 85 });
  }
  const offer = week.offers[0];
  if (offer && offer.newClients >= 2) scored.push({ finding: { key: "offer", name: offer.name, code: offer.code, count: offer.newClients }, score: 60 + Math.min(offer.newClients, 20) / 2 });
  // A best week already says its number went up.
  const move = biggestMove(week, [...(week.best.money ? ["money" as const] : []), ...(week.best.bookings ? ["bookings" as const] : [])]);
  if (move) scored.push(move);
  const source = week.sources[0];
  if (source && source.bookings >= 2) scored.push({ finding: { key: "source", source: source.key, count: source.bookings }, score: 55 + Math.min(source.bookings, 20) / 2 });
  const more = week.drifting.now - week.drifting.before;
  if (more >= 2) scored.push({ finding: { key: "drifting", now: week.drifting.now, more }, score: 40 + Math.min(more, 20) / 2 });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.finding);
};

/** Where each to-do is handled in the dashboard. */
const TODO_PATHS: Record<WeeklyTodo["key"], string> = {
  requests: "/dashboard/bookings/?tab=requests",
  refunds: "/dashboard/",
  interested: "/dashboard/insights/?tab=journey&period=month",
  ending: "/dashboard/insights/?tab=plans&period=month",
  drifting: "/dashboard/insights/?tab=clients&period=month",
};
const TODO_ORDER: readonly WeeklyTodo["key"][] = ["requests", "refunds", "interested", "ending", "drifting"];

/** The to-dos with anything in them, most urgent first, each with where it's handled. */
export const weeklyTodos = (todo: WeeklyInsights["todo"]): WeeklyTodo[] =>
  TODO_ORDER.filter((key) => todo[key] > 0).map((key) => ({ key, count: todo[key], path: TODO_PATHS[key] }));

/** The Insights tab a finding or number opens (`all`: Insights itself, at its first tab). */
const TABS: Record<WeeklyMetric | "source" | "offer" | "failures" | "drifting" | "all", string> = {
  all: "journey",
  bookings: "consultations",
  money: "revenue",
  newClients: "clients",
  visitors: "website",
  source: "website",
  offer: "plans",
  failures: "payments",
  drifting: "clients",
};

/** Insights for exactly that week (a custom period), at the tab a finding or number belongs to. */
export const weeklyPath = (range: WeeklyRange, about: keyof typeof TABS): string =>
  `/dashboard/insights/?tab=${TABS[about]}&period=custom&from=${range.monday}&to=${range.sunday}`;

/** The tab a finding opens. */
export const findingAbout = (finding: WeeklyFinding): keyof typeof TABS => {
  switch (finding.key) {
    case "up":
    case "down":
      return finding.metric;
    case "bestBookings":
      return "bookings";
    case "bestMoney":
      return "money";
    default:
      return finding.key;
  }
};
