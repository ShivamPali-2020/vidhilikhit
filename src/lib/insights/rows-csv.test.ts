import { describe, expect, it } from "vitest";
import type { BookingRowItem, MoneyRowItem, VisitRowItem } from "@/types";
import { rowsCsv, type CsvWords } from "./rows-csv";

const words: CsvWords = {
  columns: {
    date: "Date", session: "Session", name: "Name", email: "Email", phone: "Phone", consultation: "Consultation", status: "Status", how: "How booked", source: "Source",
    amount: "Amount (₹)", kind: "Kind", way: "Way", gateway: "Gateway", offer: "Offer", landing: "Landing page", device: "Device", city: "City", views: "Pages", visits: "Visits",
    reached: "Got to", signedIn: "Signed in",
  },
  service: (slug) => (slug === "career-consultation" ? "Career" : (slug ?? "")),
  status: (status) => (status === "confirmed" ? "Confirmed" : status),
  how: (how) => (how === "website" ? "Website" : how),
  kind: (kind) => (kind === "refund" ? "Refund" : "Booking"),
  device: (device) => (device === "mobile" ? "Phone" : device),
  reached: (steps) => (steps & 8 ? "Chose a time" : "Looked around"),
  when: (instant) => instant.slice(0, 10),
};

const booking: BookingRowItem = {
  id: "b1", reference: "VL-1", createdAt: "2026-12-10T10:00:00Z", startsAt: "2026-12-12T05:30:00Z", name: "Asha", email: "asha@example.com", service: "career-consultation",
  status: "confirmed", how: "website", source: "instagram", confirmBy: null, expiresAt: null, paise: 150050,
};

describe("Download CSV for each list", () => {
  it("writes bookings in the dashboard's words, with rupees for owners only", () => {
    const owner = rowsCsv("bookings", [booking], true, words);
    expect(owner.head.at(-1)).toBe("Amount (₹)");
    expect(owner.rows[0]).toEqual(["2026-12-10", "2026-12-12", "Asha", "asha@example.com", "Career", "Confirmed", "Website", "instagram", 1500.5]);
    const team = rowsCsv("sessions", [{ ...booking, paise: null }], false, words);
    expect(team.head).not.toContain("Amount (₹)");
    expect(team.rows[0]).toHaveLength(8);
  });

  it("writes money lines with refunds below zero and plans by name", () => {
    const refund: MoneyRowItem = {
      kind: "refund", way: "gateway", day: "2026-12-11", at: "2026-12-11T09:00:00Z", paise: -50000, bookingId: "b1", subscriptionId: null, service: "career-consultation",
      plan: null, gateway: "phonepe", method: null, offer: null, email: "asha@example.com", name: "Asha", reason: "owner_refund",
    };
    const plan: MoneyRowItem = { ...refund, kind: "plan", paise: 500000, service: null, plan: "Gold", method: "upi" };
    const csv = rowsCsv("money", [refund, plan], true, words);
    expect(csv.rows).toEqual([
      ["2026-12-11", "Asha", "asha@example.com", "Refund", "Career", "gateway", "phonepe", null, -500],
      ["2026-12-11", "Asha", "asha@example.com", "Booking", "Gold", "upi", "phonepe", null, 5000],
    ]);
  });

  it("writes visits with how far they got and who was signed in", () => {
    const visit: VisitRowItem = {
      id: "v1", startedAt: "2026-12-14T08:00:00Z", lastAt: "2026-12-14T08:10:00Z", newVisitor: true, source: "google", medium: "search", campaign: null, landing: "/en/",
      device: "mobile", lang: "en", city: "Pune", views: 4, steps: 8, person: { id: "p1", name: "Asha", email: "asha@example.com" },
    };
    expect(rowsCsv("visits", [visit, { ...visit, steps: 0, person: null }], true, words).rows).toEqual([
      ["2026-12-14", "google", "/en/", "Phone", "Pune", 4, "Chose a time", "asha@example.com"],
      ["2026-12-14", "google", "/en/", "Phone", "Pune", 4, "Looked around", null],
    ]);
  });
});
