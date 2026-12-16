import { describe, expect, it } from "vitest";
import { cleanRefundDay, maxEditPaise, owedAfterEdit, owedAfterRefusal, owedPartOf, refundSums, type RefundCount } from "./refunds";

const refund = (amountPaise: number, status: RefundCount["status"], reason = "declined"): RefundCount => ({ amountPaise, status, reason });

describe("refund sums", () => {
  it("splits refunds into back, on its way and owed, and what can still go back", () => {
    expect(refundSums(500000, [refund(100000, "processed"), refund(50000, "pending"), refund(200000, "owed"), refund(80000, "failed")])).toEqual({
      givenPaise: 100000,
      comingPaise: 50000,
      owedPaise: 200000,
      // Owed money is part of what can go back: a refund settles it first.
      canRefundPaise: 350000,
    });
  });

  it("leaves out a held payment the gateway released", () => {
    expect(refundSums(219900, [refund(219900, "processed", "released")])).toEqual({ givenPaise: 0, comingPaise: 0, owedPaise: 0, canRefundPaise: 219900 });
  });

  it("never says less than nothing can go back", () => {
    expect(refundSums(1000, [refund(1500, "processed")]).canRefundPaise).toBe(0);
  });
});

describe("what's owed", () => {
  it("is settled first by any refund", () => {
    expect(owedPartOf(300000, 100000)).toBe(100000);
    expect(owedPartOf(300000, 500000)).toBe(300000);
    expect(owedPartOf(0, 500000)).toBe(0);
  });

  it("grows only by what's new when a gateway refuses again", () => {
    const sums = refundSums(500000, [refund(500000, "owed")]);
    // Trying the same refund again owes nothing more.
    expect(owedAfterRefusal(sums, 500000)).toBe(500000);
    const part = refundSums(500000, [refund(200000, "owed")]);
    expect(owedAfterRefusal(part, 300000)).toBe(300000);
    // Never more than can go back.
    expect(owedAfterRefusal(refundSums(500000, [refund(400000, "processed")]), 300000)).toBe(100000);
  });

  it("moves between a refund by hand and the task when the refund is changed or removed", () => {
    // ₹3,000 of a ₹5,000 task marked; changed to the full ₹5,000: the task is settled.
    expect(owedAfterEdit(300000, 200000, 500000)).toEqual({ ownOwedPaise: 500000, owedPaise: 0 });
    // Lowered to ₹1,000: ₹4,000 is owed again.
    expect(owedAfterEdit(500000, 0, 100000)).toEqual({ ownOwedPaise: 100000, owedPaise: 400000 });
    // Removed: all it settled is owed again.
    expect(owedAfterEdit(500000, 0, 0)).toEqual({ ownOwedPaise: 0, owedPaise: 500000 });
    // A goodwill refund (nothing owed) changes nothing on the task.
    expect(owedAfterEdit(0, 0, 50000)).toEqual({ ownOwedPaise: 0, owedPaise: 0 });
  });

  it("lets a refund by hand grow by whatever else can go back", () => {
    const sums = refundSums(500000, [refund(300000, "processed"), refund(200000, "owed")]);
    expect(maxEditPaise(sums, 300000)).toBe(500000);
  });
});

describe("the day a refund was sent", () => {
  it("keeps a real date up to today", () => {
    expect(cleanRefundDay("2026-12-15", "2026-12-15")).toBe("2026-12-15");
    expect(cleanRefundDay(" 2026-12-01 ", "2026-12-15")).toBe("2026-12-01");
  });

  it("refuses the future, impossible dates and other shapes", () => {
    expect(cleanRefundDay("2026-12-16", "2026-12-15")).toBeNull();
    expect(cleanRefundDay("2026-02-30", "2026-12-15")).toBeNull();
    expect(cleanRefundDay("15/12/2026", "2026-12-15")).toBeNull();
    expect(cleanRefundDay("2019-01-01", "2026-12-15")).toBeNull();
    expect(cleanRefundDay(undefined, "2026-12-15")).toBeNull();
  });
});
