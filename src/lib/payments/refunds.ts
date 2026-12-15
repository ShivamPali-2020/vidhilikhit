import type { RefundState, RefundVia } from "../../types/database.ts";

/**
 * Refunds' sums, shared by the backend and the dashboard (docs/booking-payments/SKILL.md
 * → Refunds by hand). A refund is back with the client (`processed`, by the
 * gateway or by hand), on its way at the gateway (`pending`), or still to do
 * by hand (`owed`: the gateway refused it). Any refund settles what's owed
 * first, so the task shrinks as money goes back, however it goes.
 */

/** How money refunded by hand can go back, in the order the dashboard offers them (`refunds.via`; the database checks the same list). */
export const REFUND_VIAS = ["gateway", "upi", "bank_transfer", "cash", "card", "other"] as const satisfies readonly RefundVia[];

/** The least a refund can be: ₹1 (the gateways' least). */
export const REFUND_MIN_PAISE = 100;

/** A refund as the sums need it. `released` (a held payment given back by the gateway) isn't a refund. */
export type RefundCount = { amountPaise: number; status: RefundState; reason: string };

export type RefundSums = {
  /** Back with the client. */
  givenPaise: number;
  /** Started at the gateway, not finished. */
  comingPaise: number;
  /** Still to refund by hand. */
  owedPaise: number;
  /** The most a new refund can be: what's owed is part of it (a refund settles that first). */
  canRefundPaise: number;
};

const total = (refunds: readonly RefundCount[], status: RefundState) =>
  refunds.filter((refund) => refund.status === status && refund.reason !== "released").reduce((sum, refund) => sum + refund.amountPaise, 0);

/** What's been refunded, what's on its way, what's owed, and the most that can still go back, of `paidPaise`. */
export const refundSums = (paidPaise: number, refunds: readonly RefundCount[]): RefundSums => {
  const givenPaise = total(refunds, "processed");
  const comingPaise = total(refunds, "pending");
  return { givenPaise, comingPaise, owedPaise: total(refunds, "owed"), canRefundPaise: Math.max(0, paidPaise - givenPaise - comingPaise) };
};

/** How much of a refund of `amountPaise` settles what's owed (owed money goes first). */
export const owedPartOf = (owedPaise: number, amountPaise: number): number => Math.max(0, Math.min(owedPaise, amountPaise));

/**
 * What's owed after the gateway refused a refund of `amountPaise`: what was
 * owed already is part of it (a second try of the same refund owes nothing
 * more), and never more than can still go back.
 */
export const owedAfterRefusal = (sums: RefundSums, amountPaise: number): number => Math.min(sums.canRefundPaise, Math.max(sums.owedPaise, amountPaise));

/**
 * A refund by hand changed to `amountPaise`. The money owed it settled and
 * what's still owed are one pool: a bigger refund settles more of it, a
 * smaller one (or removing it, at 0) puts the difference back on the task.
 */
export const owedAfterEdit = (ownOwedPaise: number, owedPaise: number, amountPaise: number): { ownOwedPaise: number; owedPaise: number } => {
  const pool = ownOwedPaise + owedPaise;
  const settled = Math.max(0, Math.min(pool, amountPaise));
  return { ownOwedPaise: settled, owedPaise: pool - settled };
};

/** The most a refund by hand of `ownPaise` can be changed to: its own amount and whatever else can go back. */
export const maxEditPaise = (sums: RefundSums, ownPaise: number): number => ownPaise + sums.canRefundPaise;

/** The earliest day a refund can say it was sent. */
const FIRST_DAY = "2025-01-01";

/** A typed refund day ("2026-12-15") as it's kept: a real date, not after `today` (India date), not absurdly old; else null. */
export const cleanRefundDay = (value: string | undefined | null, today: string): string | null => {
  const day = (value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return null;
  return day >= FIRST_DAY && day <= today ? day : null;
};
