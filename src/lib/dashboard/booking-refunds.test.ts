import { describe, expect, it } from "vitest";
import type { DashboardBooking, DashboardRefund } from "@/types";
import { bookingRefunds } from "./booking-refunds";

const booking = (over: Partial<DashboardBooking>) => ({ amountPaise: 300_000, paidBy: "online", payment: null, ...over }) as DashboardBooking;
const payment = (status: "captured" | "refunded" | "authorized") =>
  ({ status, refundedPaise: 0, provider: "phonepe", providerOrderId: "order_1", providerPaymentId: "pay_1", method: null, failureReason: null, failedAt: null }) as const;
const refund = (amountPaise: number, status: DashboardRefund["status"], over: Partial<DashboardRefund> = {}): DashboardRefund => ({
  id: `${status}-${amountPaise}`,
  amountPaise,
  status,
  reason: "owner_refund",
  createdAt: "2026-12-15T00:00:00Z",
  byHand: status === "owed",
  via: null,
  reference: null,
  refundedOn: null,
  note: null,
  byName: null,
  replacedByHand: false,
  ...over,
});

describe("bookingRefunds", () => {
  it("counts a charged online payment, with what's owed as part of what can go back", () => {
    const owed = refund(100_000, "owed");
    const found = bookingRefunds(booking({ payment: payment("captured") }), [refund(50_000, "processed"), owed, refund(20_000, "failed")]);
    expect(found).toEqual({ paidPaise: 300_000, sums: { givenPaise: 50_000, comingPaise: 0, owedPaise: 100_000, canRefundPaise: 250_000 }, owed });
  });

  it("counts what was paid directly", () => {
    expect(bookingRefunds(booking({ paidBy: "outside" }), [refund(100_000, "processed", { byHand: true })])?.sums.canRefundPaise).toBe(200_000);
  });

  it("has nothing for a payment not charged, one the gateway let go, a free or credit booking, or team members", () => {
    expect(bookingRefunds(booking({ payment: payment("authorized") }), [])).toBeNull();
    expect(bookingRefunds(booking({ payment: payment("refunded") }), [refund(300_000, "processed", { reason: "released" })])).toBeNull();
    expect(bookingRefunds(booking({ paidBy: "free", amountPaise: 0 }), [])).toBeNull();
    expect(bookingRefunds(booking({ paidBy: "subscription" }), [])).toBeNull();
    expect(bookingRefunds(booking({ paidBy: "outside", amountPaise: null }), [])).toBeNull();
  });
});
