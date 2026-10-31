import type { BookingStatus } from "../../types/database.ts";
import type { BookingRules } from "../../types/booking.ts";

/**
 * Deadlines and refunds for a booking, under the refund policy
 * (`src/content/<lang>/refund.json`). Pure and self-contained, shared by the
 * account page (to show what a cancellation returns) and the backend (which
 * acts on it).
 */

const MINUTE = 60_000;

/** Confirming waits this long less than Razorpay's window, so a capture never races the payment's release. */
export const CAPTURE_MARGIN_MINUTES = 30;

/**
 * When Siddhesh must confirm by: before Razorpay releases the held payment,
 * and at least `confirmBeforeMinutes` before the session.
 */
export const confirmDeadline = (startsAt: string, authorizedAt: number, rules: BookingRules): string =>
  new Date(
    Math.min(
      Date.parse(startsAt) - rules.confirmBeforeMinutes * MINUTE,
      authorizedAt + (rules.captureWindowMinutes - CAPTURE_MARGIN_MINUTES) * MINUTE,
    ),
  ).toISOString();

/**
 * What cancelling returns:
 * - `release`: the payment was only held (not confirmed yet), so all of it goes back.
 * - `refund`: a confirmed session; `percent` of it goes back (all of it early, nothing late).
 */
export type CancellationTerms = { kind: "release" | "refund"; percent: number; amountPaise: number };

type CancelQuery = {
  status: BookingStatus;
  startsAt: string;
  amountPaise: number;
  now: number;
  rules: BookingRules;
};

/** The terms for cancelling now, or null when the booking can't be cancelled (already started, done or closed). */
export const cancellationTerms = ({ status, startsAt, amountPaise, now, rules }: CancelQuery): CancellationTerms | null => {
  if (status === "awaiting_approval") return { kind: "release", percent: 100, amountPaise };
  if (status !== "confirmed") return null;
  const start = Date.parse(startsAt);
  if (now >= start) return null;
  const percent = start - now >= rules.refunds.fullBeforeHours * 60 * MINUTE ? 100 : rules.refunds.latePercent;
  return { kind: "refund", percent, amountPaise: Math.round((amountPaise * percent) / 100) };
};
