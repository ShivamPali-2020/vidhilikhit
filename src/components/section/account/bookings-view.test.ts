import { describe, expect, it } from "vitest";
import enAccount from "@/content/en/account.json";
import type { AccountBooking } from "@/types";
import { bookingBucket, bookingChargeText, isUpcomingBooking, nextUpcomingBooking } from "./bookings-view";

const makeBooking = (overrides: Partial<AccountBooking> = {}): AccountBooking => ({
  id: "b1",
  reference: "VL-TEST01",
  serviceSlug: "birth-chart",
  startsAt: "2026-11-15T10:00:00.000Z",
  endsAt: "2026-11-15T11:00:00.000Z",
  status: "confirmed",
  amountPaise: 199900,
  meetUrl: null,
  confirmBy: null,
  payment: null,
  paidBy: "online",
  planLabel: null,
  ownBooking: true,
  offer: null,
  gatewayDiscountPaise: 0,
  payBy: null,
  notes: null,
  consultations: null,
  ...overrides,
});

describe("account bookings view helpers", () => {
  const now = Date.parse("2026-11-12T09:00:00.000Z");

  it("buckets upcoming, completed, and past/incomplete bookings accurately", () => {
    const upcoming = makeBooking({ id: "u1", status: "awaiting_approval" });
    const completed = makeBooking({
      id: "c1",
      status: "completed",
      startsAt: "2026-11-10T10:00:00.000Z",
      endsAt: "2026-11-10T11:00:00.000Z",
    });
    const declinedFuture = makeBooking({ id: "p1", status: "declined" });
    const expiredFuture = makeBooking({ id: "p2", status: "expired" });
    const staleHold = makeBooking({
      id: "p3",
      status: "held",
      startsAt: "2026-11-10T10:00:00.000Z",
      endsAt: "2026-11-10T11:00:00.000Z",
    });

    expect(isUpcomingBooking(upcoming, now)).toBe(true);
    expect(isUpcomingBooking(declinedFuture, now)).toBe(false);
    expect(bookingBucket(upcoming, now)).toBe("upcoming");
    expect(bookingBucket(completed, now)).toBe("completed");
    expect(bookingBucket(declinedFuture, now)).toBe("past");
    expect(bookingBucket(expiredFuture, now)).toBe("past");
    expect(bookingBucket(staleHold, now)).toBe("past");
  });

  it("picks the soonest upcoming session as the spotlight", () => {
    const later = makeBooking({ id: "later", startsAt: "2026-11-20T10:00:00.000Z", endsAt: "2026-11-20T11:00:00.000Z" });
    const sooner = makeBooking({ id: "sooner", startsAt: "2026-11-13T10:00:00.000Z", endsAt: "2026-11-13T11:00:00.000Z" });
    const cancelledEarlier = makeBooking({
      id: "cancelled",
      status: "cancelled",
      startsAt: "2026-11-12T12:00:00.000Z",
      endsAt: "2026-11-12T13:00:00.000Z",
    });

    expect(nextUpcomingBooking([later, cancelledEarlier, sooner], now)?.id).toBe("sooner");
    expect(nextUpcomingBooking([cancelledEarlier], now)).toBeNull();
  });

  it("formats subscription plan bookings instead of showing zero currency", () => {
    const labels = enAccount.sections.account.account.bookings;
    const planWithLabel = makeBooking({ paidBy: "subscription", amountPaise: 0, planLabel: "Yearly Guidance" });
    const planNoLabel = makeBooking({ paidBy: "subscription", amountPaise: 0, planLabel: null });
    const paid = makeBooking({ paidBy: "online", amountPaise: 496500 });

    expect(bookingChargeText(planWithLabel, labels, "en")).toBe("Yearly Guidance");
    expect(bookingChargeText(planNoLabel, labels, "en")).toBe("Plan credit");
    expect(bookingChargeText(paid, labels, "en")).toContain("4,965");
  });
});

