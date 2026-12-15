import { refundSums, type RefundSums } from "@/lib/payments/refunds";
import type { DashboardBooking, DashboardRefund } from "@/types";

/** What a booking's refunds stand at (owners): what was paid, its sums, and the refund still to send by hand. */
export type BookingRefunds = { paidPaise: number; sums: RefundSums; owed: DashboardRefund | null };

/**
 * What a booking can refund, for owners (docs/booking-payments/SKILL.md →
 * Refunds by hand): an online payment that was charged (not a held one the
 * gateway let go), or what was paid to Siddhesh directly. Null when nothing
 * was paid (free, a credit, not paid yet) or for team members (no amounts).
 */
export const bookingRefunds = (booking: DashboardBooking, refunds: readonly DashboardRefund[]): BookingRefunds | null => {
  const amount = booking.amountPaise ?? 0;
  if (amount <= 0) return null;
  const charged =
    booking.paidBy === "online" &&
    (booking.payment?.status === "captured" || booking.payment?.status === "refunded") &&
    !refunds.some((refund) => refund.reason === "released");
  if (!charged && booking.paidBy !== "outside") return null;
  return { paidPaise: amount, sums: refundSums(amount, refunds), owed: refunds.find((refund) => refund.status === "owed") ?? null };
};
