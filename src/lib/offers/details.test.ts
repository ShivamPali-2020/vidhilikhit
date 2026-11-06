import { describe, expect, it } from "vitest";
import { bookedOfferFrom, gatewayOfferFrom } from "./details";

describe("offer details on a booking", () => {
  it("reads Siddhesh's offer as it was booked", () => {
    expect(
      bookedOfferFrom({ name: "Diwali offer", kind: "code", code: "DIWALI", audience: "loyal", discount: { type: "percent", percent: 20, maxDiscountPaise: 60_000 }, discountPaise: 60_000 }),
    ).toEqual({ name: "Diwali offer", kind: "code", code: "DIWALI", audience: "loyal", discount: { type: "percent", percent: 20, maxDiscountPaise: 60_000 }, discountPaise: 60_000 });
  });

  it("reads nothing from bookings without one, or from something it can't read", () => {
    expect(bookedOfferFrom(null)).toBeNull();
    expect(bookedOfferFrom({ name: "No terms" })).toBeNull();
    expect(bookedOfferFrom(["a"])).toBeNull();
  });

  it("reads a gateway's offer, with what it took off and any cashback", () => {
    expect(gatewayOfferFrom({ provider: "cashfree", id: "cb-77", code: "HDFCCB", title: " HDFC cashback ", type: "CASHBACK", discountPaise: 0, cashbackPaise: 15_000 })).toEqual({
      provider: "cashfree",
      id: "cb-77",
      code: "HDFCCB",
      title: "HDFC cashback",
      description: null,
      type: "CASHBACK",
      discountPaise: 0,
      cashbackPaise: 15_000,
    });
    expect(gatewayOfferFrom({ id: "offer_X" })).toBeNull();
  });
});
