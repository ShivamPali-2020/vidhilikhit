/**
 * Insights' urgent pushes (docs/dashboard/SKILL.md → Insights → Urgent
 * pushes): the facts the database gives (`insights_urgent()`) and the alerts
 * the rules in `src/lib/insights/urgent.ts` make of them. Relative imports
 * only: the backend bundles this file.
 */

/** What `insights_urgent()` returns. */
export type UrgentFacts = {
  /** Each gateway's failed tries in the last hour (errors and windows never opened) and how many people. */
  failing: { gateway: string; failed: number; people: number }[];
  /** Payments that went through in the last hour. */
  paid: number;
  /** Requests whose confirm-by deadline is within 2 hours, soonest first. */
  expiring: { id: string; name: string; service: string; startsAt: string; confirmBy: string }[];
  quiet: {
    /** The last booking that went through, and when it was made. */
    lastId: string | null;
    lastAt: string | null;
    /** When bookings start (the first that went through). */
    keptFrom: string | null;
    /** Bookings in the past 56 days, and their median gap in hours. */
    recent: number;
    usualGapHours: number | null;
    /** The first day with visitors counted. */
    visitsFrom: string | null;
    /** Visitors since the last booking's day (India dates), over `daysSince` days. */
    visitorsSince: number;
    daysSince: number | null;
    /** The usual visitors a day in the 56 days before it. */
    usualVisitors: number;
  };
};

/** One urgent push to send (once per `key`). */
export type UrgentAlert =
  | { kind: "failing"; key: string; gateway: string; failed: number; people: number }
  | { kind: "expiring"; key: string; id: string; name: string; service: string; startsAt: string; confirmBy: string }
  | { kind: "quiet"; key: string; days: number; lastAt: string };
