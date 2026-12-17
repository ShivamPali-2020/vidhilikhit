import type { UrgentAlert, UrgentFacts } from "../../types/urgent.ts";

/**
 * The urgent pushes' rules (docs/dashboard/SKILL.md → Insights → Urgent
 * pushes): which problems are serious enough to buzz the team's phones now.
 * Fixed rules, checked by the sweep every 5 minutes; each alert has a `key`
 * so it goes once. Pure, so it's tested. Relative imports only: the backend
 * bundles this file.
 */

const IST_OFFSET_MS = 330 * 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Payments failing: at least this many failed tries in the hour, from at least this many people, and none paid. */
export const FAILING_TRIES = 3;
export const FAILING_PEOPLE = 2;
/** A gateway's "payments failing" push goes at most once in this long. */
export const FAILING_GAP_MS = 3 * HOUR_MS;
/** No bookings: only after this long of bookings, with at least this many in the past 8 weeks (one a week). */
export const QUIET_HISTORY_MS = 56 * DAY_MS;
export const QUIET_RECENT = 8;
/** …and longer than both of these since the last one. */
export const QUIET_MIN_HOURS = 72;
export const QUIET_GAP_TIMES = 3;
/** …while visitors kept coming: at least this share of a usual day's. */
export const QUIET_VISITORS_SHARE = 0.5;
/** Night, India time: no pushes from 10 pm to 7 am (except a request about to expire). */
export const NIGHT_FROM = 22;
export const NIGHT_TO = 7;

/** 10 pm to 7 am, India time. */
export const isNight = (now: number): boolean => {
  const hour = new Date(now + IST_OFFSET_MS).getUTCHours();
  return hour >= NIGHT_FROM || hour < NIGHT_TO;
};

/** Gateways failing now: enough failed tries from enough people in the last hour, nobody paid, and not pushed in the last 3 hours (`recent`). */
const failingAlerts = (facts: UrgentFacts, now: number, recent: readonly string[]): UrgentAlert[] =>
  facts.paid > 0
    ? []
    : facts.failing
        .filter((item) => item.failed >= FAILING_TRIES && item.people >= FAILING_PEOPLE && !recent.includes(item.gateway))
        .map((item) => ({ kind: "failing", key: `${item.gateway}|${Math.floor(now / FAILING_GAP_MS)}`, gateway: item.gateway, failed: item.failed, people: item.people }));

/** No bookings for unusually long while visitors keep coming (once per quiet stretch: keyed by the last booking). */
const quietAlert = (facts: UrgentFacts, now: number): UrgentAlert | null => {
  const q = facts.quiet;
  if (!q.lastId || !q.lastAt || !q.keptFrom) return null;
  if (now - Date.parse(q.keptFrom) < QUIET_HISTORY_MS || q.recent < QUIET_RECENT) return null;
  const hours = (now - Date.parse(q.lastAt)) / HOUR_MS;
  if (hours <= QUIET_MIN_HOURS || hours <= QUIET_GAP_TIMES * (q.usualGapHours ?? 0)) return null;
  // Visitors are only weighed once 8 weeks of them are counted.
  const counted = q.visitsFrom !== null && now - Date.parse(`${q.visitsFrom}T00:00:00+05:30`) >= QUIET_HISTORY_MS;
  if (counted) {
    const perDay = q.visitorsSince / Math.max(q.daysSince ?? 0, 1);
    if (q.usualVisitors <= 0 || perDay < QUIET_VISITORS_SHARE * q.usualVisitors) return null;
  }
  return { kind: "quiet", key: q.lastId, days: Math.floor(hours / 24), lastAt: q.lastAt };
};

/**
 * The urgent pushes due now: requests about to expire (any hour, since
 * waiting would let them be declined and refunded), then (not at night)
 * gateways failing and no bookings for unusually long. `recentFailing`:
 * gateways already pushed in the last 3 hours.
 */
export const urgentAlerts = (facts: UrgentFacts, now: number, recentFailing: readonly string[] = []): UrgentAlert[] => {
  const expiring: UrgentAlert[] = facts.expiring.map((item) => ({ kind: "expiring", key: item.id, ...item }));
  if (isNight(now)) return expiring;
  const quiet = quietAlert(facts, now);
  return [...expiring, ...failingAlerts(facts, now, recentFailing), ...(quiet ? [quiet] : [])];
};
