import { describe, expect, it } from "vitest";
import type { ClientRecord, DashboardBooking } from "@/types";
import { clientsFrom, netPaise, summaryWithoutBookings } from "./clients";

const NOW = Date.parse("2026-11-10T12:00:00Z");
const booking = (id: string, email: string, startsAt: string, status: DashboardBooking["status"], payment: DashboardBooking["payment"], extra: Partial<DashboardBooking> = {}): DashboardBooking => ({
  id,
  reference: `VL-${id}`,
  hasAccount: true,
  serviceSlug: "career-consultation",
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + 25 * 60_000).toISOString(),
  busyUntil: startsAt,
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
  createdAt: startsAt,
  locale: "en",
  contactName: "Asha",
  contactEmail: email,
  contactPhone: "+919876543210",
  birth: null,
  partner: null,
  address: "",
  question: "",
  combo: null,
  questions: null,
  extra: [],
  plan: null,
  payment,
  ...extra,
});
const charged = { status: "captured" as const, refundedPaise: 0, provider: "razorpay", providerOrderId: "order_1", providerPaymentId: "pay_1", method: "upi", failureReason: null, failedAt: null };

describe("clients", () => {
  it("are grouped by email with their sessions, money and what's next", () => {
    const clients = clientsFrom(
      [
        booking("1", "Asha@example.com", "2026-11-01T05:00:00Z", "completed", charged, { contactName: "Asha P." }),
        booking("2", "asha@example.com", "2026-11-12T05:00:00Z", "confirmed", charged, { serviceSlug: "match-making", createdAt: "2026-11-05T05:00:00Z", contactName: "Asha Patil" }),
        booking("3", "asha@example.com", "2026-11-03T05:00:00Z", "refunded", { ...charged, status: "refunded", refundedPaise: 329_900 }),
        booking("4", "asha@example.com", "2026-11-20T05:00:00Z", "held", null),
        booking("5", "ravi@example.com", "2026-11-02T05:00:00Z", "awaiting_approval", { ...charged, status: "authorized" }),
      ],
      NOW,
    );
    expect(clients.map((client) => client.email)).toEqual(["asha@example.com", "ravi@example.com"]);
    expect(clients[0]).toMatchObject({
      name: "Asha Patil",
      bookings: 3,
      sessions: 1,
      upcoming: "2026-11-12T05:00:00Z",
      lastSession: "2026-11-01T05:00:00Z",
      firstBooked: "2026-11-01T05:00:00Z",
      paidPaise: 659_800,
      services: ["match-making", "career-consultation"],
    });
    expect(clients[1]).toMatchObject({ bookings: 1, sessions: 0, paidPaise: 0 });
  });

  it("count sessions paid to Siddhesh directly, but not free ones or cancelled ones", () => {
    const [client] = clientsFrom(
      [
        booking("1", "walkin@example.com", "2026-11-01T05:00:00Z", "completed", null, { paidBy: "outside", amountPaise: 150_000, madeByTeam: true }),
        booking("2", "walkin@example.com", "2026-11-12T05:00:00Z", "confirmed", null, { paidBy: "free", amountPaise: 0, madeByTeam: true }),
        booking("3", "walkin@example.com", "2026-11-14T05:00:00Z", "cancelled", null, { paidBy: "outside", amountPaise: 150_000, madeByTeam: true }),
      ],
      NOW,
    );
    expect(client).toMatchObject({ bookings: 3, sessions: 1, paidPaise: 150_000 });
  });

  it("leave money out for team members, who see no amounts", () => {
    const [client] = clientsFrom([booking("1", "asha@example.com", "2026-11-01T05:00:00Z", "completed", null, { amountPaise: null })], NOW);
    expect(client).toMatchObject({ bookings: 1, sessions: 1, paidPaise: null });
  });

  it("count only what was charged and kept", () => {
    expect(netPaise({ status: "captured", refundedPaise: 100_000 }, 329_900)).toBe(229_900);
    expect(netPaise({ status: "authorized", refundedPaise: 0 }, 329_900)).toBe(0);
    expect(netPaise(null, 329_900)).toBe(0);
  });
});

describe("summaryWithoutBookings", () => {
  const record: ClientRecord = {
    email: "meera@example.com",
    name: "Meera Joshi",
    phone: "+919800000001",
    locale: "mr",
    gender: "female",
    birth: null,
    addedByName: "Priya",
    createdAt: "2026-12-01T05:00:00.000Z",
  };
  const plan = { contactName: "Meera J", locale: "hi", createdAt: "2026-11-20T05:00:00.000Z" };

  it("a client added by hand: their saved details, no sessions, since they were added", () => {
    expect(summaryWithoutBookings("meera@example.com", record, plan, true)).toEqual({
      email: "meera@example.com",
      name: "Meera Joshi",
      phone: "+919800000001",
      locale: "mr",
      bookings: 0,
      sessions: 0,
      upcoming: null,
      lastSession: null,
      firstBooked: "2026-12-01T05:00:00.000Z",
      paidPaise: 0,
      services: [],
    });
  });

  it("someone who only has a plan: from the plan; team members see no money", () => {
    expect(summaryWithoutBookings("meera@example.com", null, plan, false)).toMatchObject({ name: "Meera J", phone: "", locale: "hi", firstBooked: plan.createdAt, paidPaise: null });
    expect(summaryWithoutBookings("meera@example.com", null, { ...plan, contactName: " " }, true)?.name).toBe("meera");
  });

  it("nobody at all: null", () => {
    expect(summaryWithoutBookings("meera@example.com", null, null, true)).toBeNull();
  });
});
