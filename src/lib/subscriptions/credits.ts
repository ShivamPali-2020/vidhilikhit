import type { CreditChoice, LineBalance, SubscriptionState } from "../../types/subscription.ts";

/**
 * Credits on clients' subscriptions (docs/subscriptions/SKILL.md): what's
 * left on a line, where a subscription stands, and which credit a booking
 * uses. Pure and self-contained (relative imports only); the database checks
 * the same when a booking is made (`check_subscription_credit()`).
 */

/** Days before the end a subscription counts as "ending" (the renewal window). */
export const ENDING_DAYS = 30;

const DAY = 86_400_000;

/** A line's counts from the database (`subscription_lines()`), as its balance. */
export const lineBalance = (row: { line_id: string; services: unknown; credits: number; adjusted: number; waiting: number; used: number }): LineBalance => {
  const total = Math.max(0, row.credits + row.adjusted);
  return {
    id: row.line_id,
    services: Array.isArray(row.services) ? row.services.filter((slug): slug is string => typeof slug === "string") : [],
    total,
    adjusted: row.adjusted,
    waiting: row.waiting,
    used: row.used,
    left: Math.max(0, total - row.waiting - row.used),
  };
};

/** Where a subscription stands at `now`. */
export const subscriptionState = (subscription: { status: string; startsAt: string; endsAt: string }, now: number): SubscriptionState => {
  if (subscription.status === "cancelled") return "cancelled";
  const start = Date.parse(subscription.startsAt);
  const end = Date.parse(subscription.endsAt);
  if (end <= now) return "ended";
  if (start > now) return "upcoming";
  return end - now <= ENDING_DAYS * DAY ? "ending" : "active";
};

/** Whole days left until it ends (0 once ended). */
export const daysLeft = (endsAt: string, now: number): number => Math.max(0, Math.ceil((Date.parse(endsAt) - now) / DAY));

/** Credits left on every line, added up. */
export const creditsLeft = (lines: readonly LineBalance[]): number => lines.reduce((sum, line) => sum + line.left, 0);

/** A subscription as picking a credit needs it. */
export type CreditSource = { id: string; status: string; startsAt: string; endsAt: string; lines: readonly LineBalance[] };

/** Why no credit could be used for a booking (the booking page says so in words). */
export type NoCredit = "no_plan" | "not_covered" | "used_up" | "after_end" | "before_start";

/**
 * The credit a booking of `slug` at `startsAt` uses: of the subscriptions
 * that run at that time and cover it with a credit left, the one ending
 * soonest (so nothing is wasted), and on it a line for that consultation
 * alone before a shared pool. Otherwise why none applies, most helpful first:
 * the time is after (or before) a plan that covers it, its credits are used
 * up, no plan covers it, or there's no plan at all.
 */
export const pickCredit = (subscriptions: readonly CreditSource[], slug: string, startsAt: string): { choice: CreditChoice } | { reason: NoCredit; endsAt?: string } => {
  const start = Date.parse(startsAt);
  const live = subscriptions.filter((subscription) => subscription.status === "active");
  const covering = live.filter((subscription) => subscription.lines.some((line) => line.services.includes(slug)));
  if (covering.length === 0) return { reason: live.length === 0 ? "no_plan" : "not_covered" };
  const withCredit = covering.filter((subscription) => subscription.lines.some((line) => line.services.includes(slug) && line.left > 0));
  const inTime = withCredit
    .filter((subscription) => start >= Date.parse(subscription.startsAt) && start < Date.parse(subscription.endsAt))
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt) || a.id.localeCompare(b.id));
  const chosen = inTime[0];
  if (chosen) {
    const line = [...chosen.lines]
      .filter((item) => item.services.includes(slug) && item.left > 0)
      .sort((a, b) => a.services.length - b.services.length || a.left - b.left)[0];
    if (line) return { choice: { subscriptionId: chosen.id, lineId: line.id } };
  }
  if (withCredit.length === 0) return { reason: "used_up" };
  const before = withCredit.filter((subscription) => start < Date.parse(subscription.startsAt));
  if (before.length === withCredit.length) return { reason: "before_start" };
  const latest = [...withCredit].sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt))[0];
  return { reason: "after_end", ...(latest ? { endsAt: latest.endsAt } : {}) };
};

/**
 * The last time a booking with a plan's credit can start: the end of the
 * subscription (of those covering `slug` with a credit left) that ends
 * latest; null when none does. The plan booking page's times stop there.
 */
export const creditWindowEnd = (subscriptions: readonly CreditSource[], slug: string, now: number): number | null => {
  const ends = subscriptions
    .filter((subscription) => subscription.status === "active" && Date.parse(subscription.endsAt) > now)
    .filter((subscription) => subscription.lines.some((line) => line.services.includes(slug) && line.left > 0))
    .map((subscription) => Date.parse(subscription.endsAt));
  return ends.length > 0 ? Math.max(...ends) : null;
};
