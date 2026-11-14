import { describe, expect, it } from "vitest";
import type { DashboardBooking } from "@/types";
import { requestStanding } from "./standing";

/** A 25-minute booking with the 10-minute gap, starting at an IST "HH:MM" on 3 Nov 2026. */
const booking = (id: string, time: string, status: DashboardBooking["status"] = "awaiting_approval"): DashboardBooking => {
  const start = Date.parse(`2026-11-03T${time}:00+05:30`);
  return {
    id,
    reference: id,
    hasAccount: true,
    serviceSlug: "career-consultation",
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 25 * 60_000).toISOString(),
    busyUntil: new Date(start + 35 * 60_000).toISOString(),
    status,
    amountPaise: 329_900,
    price: null,
    offerId: null,
    offerLabel: null,
    gatewayOffer: null,
    meetUrl: null,
    confirmBy: null,
    madeByTeam: false,
    paidBy: "online",
    holdExpiresAt: null,
    createdAt: "2026-11-02T00:00:00Z",
    locale: "en",
    contactName: id,
    contactEmail: `${id}@example.com`,
    contactPhone: "",
    birth: null,
    partner: null,
    address: "",
    question: "",
    combo: null,
    questions: null,
    extra: [],
  plan: null,
    payment: null,
  };
};

describe("requestStanding", () => {
  const asha = booking("asha", "10:00");
  const ravi = booking("ravi", "10:00");
  const meera = booking("meera", "10:30"); // starts inside the others' gap
  const later = booking("later", "11:30");
  const requests = [asha, ravi, meera, later];

  it("finds the other requests for an overlapping time, gap included", () => {
    expect(requestStanding(asha, requests, []).others.map((item) => item.id)).toEqual(["ravi", "meera"]);
    expect(requestStanding(later, requests, []).others).toEqual([]);
  });

  it("says when the time is already confirmed for someone else", () => {
    const confirmed = booking("session", "10:30", "confirmed");
    expect(requestStanding(asha, requests, [confirmed]).takenBy?.id).toBe("session");
    expect(requestStanding(later, requests, [confirmed]).takenBy).toBeNull(); // the session and its gap end at 11:05
  });
});
