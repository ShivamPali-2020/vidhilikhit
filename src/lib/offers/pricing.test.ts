import { describe, expect, it } from "vitest";
import { bestOffer, coversPlan, coversService, discountFor, isLive, normalizeCode, notLiveReason } from "./pricing";

const NOW = Date.parse("2026-11-07T12:00:00+05:30");
const rule = { startsAt: "2026-11-06T00:00:00+05:30", endsAt: "2026-11-10T00:00:00+05:30", paused: false, archivedAt: null };

describe("offer pricing", () => {
  it("rounds a percentage to the rupee and keeps to its cap", () => {
    expect(discountFor({ type: "percent", percent: 15, maxDiscountPaise: null }, 329900)).toBe(49500);
    expect(discountFor({ type: "percent", percent: 15, maxDiscountPaise: 30000 }, 329900)).toBe(30000);
    expect(discountFor({ type: "percent", percent: 10, maxDiscountPaise: null }, 499900)).toBe(50000);
  });

  it("takes a fixed amount, never more than the price: 100% or more off is free", () => {
    expect(discountFor({ type: "flat", flatPaise: 50000 }, 329900)).toBe(50000);
    expect(discountFor({ type: "flat", flatPaise: 500000 }, 329900)).toBe(329900);
    expect(discountFor({ type: "percent", percent: 100, maxDiscountPaise: null }, 329900)).toBe(329900);
    expect(discountFor({ type: "flat", flatPaise: 50050 }, 329900)).toBe(50000);
  });

  it("never leaves less than ₹1 to pay (it's free instead)", () => {
    expect(discountFor({ type: "flat", flatPaise: 10000 }, 10050)).toBe(10050);
    expect(discountFor({ type: "flat", flatPaise: 10000 }, 0)).toBe(0);
  });

  it("knows when an offer runs, and why not", () => {
    expect(isLive(rule, NOW)).toBe(true);
    expect(notLiveReason({ ...rule, startsAt: "2026-11-08T00:00:00+05:30" }, NOW)).toBe("not_started");
    expect(notLiveReason({ ...rule, endsAt: "2026-11-07T11:00:00+05:30" }, NOW)).toBe("ended");
    expect(notLiveReason({ ...rule, endsAt: null }, NOW)).toBeNull();
    expect(notLiveReason({ ...rule, paused: true }, NOW)).toBe("paused");
    expect(notLiveReason({ ...rule, archivedAt: "2026-11-07T00:00:00Z" }, NOW)).toBe("ended");
  });

  it("covers all consultations or the ones chosen", () => {
    expect(coversService({ services: null, appliesTo: "all" }, "career-consultation")).toBe(true);
    expect(coversService({ services: ["match-making"], appliesTo: "all" }, "career-consultation")).toBe(false);
  });

  it("covers single consultations only, or combos only, when none are picked", () => {
    expect(coversService({ services: null, appliesTo: "all" }, "family-pack", true)).toBe(true);
    expect(coversService({ services: null, appliesTo: "singles" }, "career-consultation")).toBe(true);
    expect(coversService({ services: null, appliesTo: "singles" }, "family-pack", true)).toBe(false);
    expect(coversService({ services: null, appliesTo: "combos" }, "family-pack", true)).toBe(true);
    expect(coversService({ services: null, appliesTo: "combos" }, "career-consultation")).toBe(false);
    // Picked consultations win over the scope.
    expect(coversService({ services: ["family-pack"], appliesTo: "singles" }, "family-pack", true)).toBe(true);
  });

  it("keeps plan offers and consultation offers apart", () => {
    // A plans-scope offer never covers a consultation.
    expect(coversService({ services: null, appliesTo: "plans" }, "career-consultation")).toBe(false);
    expect(coversService({ services: null, appliesTo: "plans" }, "family-pack", true)).toBe(false);
    // Only a plans-scope offer covers a plan; a consultation-scope one never does.
    expect(coversPlan({ services: null, appliesTo: "plans" }, "gold-plan")).toBe(true);
    expect(coversPlan({ services: null, appliesTo: "all" }, "gold-plan")).toBe(false);
    // A plans offer can name specific plans.
    expect(coversPlan({ services: ["gold-plan"], appliesTo: "plans" }, "gold-plan")).toBe(true);
    expect(coversPlan({ services: ["silver-plan"], appliesTo: "plans" }, "gold-plan")).toBe(false);
  });

  it("applies one offer: the one that takes most off, the first of equals", () => {
    const code = { id: "code", discountPaise: 50000 };
    expect(bestOffer([code, { id: "sale", discountPaise: 50000 }])).toBe(code);
    expect(bestOffer([code, { id: "sale", discountPaise: 60000 }])?.id).toBe("sale");
    expect(bestOffer([])).toBeNull();
  });

  it("reads a typed code the way it's stored", () => {
    expect(normalizeCode(" diwali 500 ")).toBe("DIWALI500");
    expect(normalizeCode("fam-ily")).toBe("FAM-ILY");
    expect(normalizeCode("no!")).toBeNull();
    expect(normalizeCode("ab")).toBeNull();
    // Google sign-in comes back with ?code=<uuid>: never an offer code.
    expect(normalizeCode("68b0b13c-84d5-4ed5-8f2a-1c9e0d7b5a31")).toBeNull();
  });
});
