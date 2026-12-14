import { describe, expect, it } from "vitest";
import { earnedBadges, hasBadge, meetsBadgeRule, nextBadge, standingFromPlans, type BadgeSetting, type ClientStanding } from "./badges";

const settings: BadgeSetting[] = [
  { kind: "regular", enabled: true, name: { en: "Regular" }, color: "sky", threshold: 3 },
  { kind: "loyal", enabled: true, name: { en: "Loyal", hi: "निष्ठावान" }, color: "gold", threshold: 10 },
  { kind: "premium", enabled: true, name: { en: "Premium" }, color: "violet", threshold: null },
  { kind: "longterm", enabled: true, name: { en: "Long-term" }, color: "emerald", threshold: 12 },
];
const standing = (over: Partial<ClientStanding> = {}): ClientStanding => ({ sessions: 0, paidPlan: false, planMonths: 0, renewed: false, ...over });

describe("earning a badge", () => {
  it("counts sessions for Regular and Loyal", () => {
    expect(hasBadge("regular", standing({ sessions: 3 }), 3)).toBe(true);
    expect(hasBadge("regular", standing({ sessions: 2 }), 3)).toBe(false);
    expect(hasBadge("loyal", standing({ sessions: 10 }), 10)).toBe(true);
  });

  it("Premium needs an active paid plan; Long-term 12 months or a renewal", () => {
    expect(hasBadge("premium", standing({ paidPlan: true }), null)).toBe(true);
    expect(hasBadge("premium", standing(), null)).toBe(false);
    expect(hasBadge("longterm", standing({ planMonths: 12 }), 12)).toBe(true);
    expect(hasBadge("longterm", standing({ renewed: true }), 12)).toBe(true);
    expect(hasBadge("longterm", standing({ planMonths: 6 }), 12)).toBe(false);
  });

  it("applies owner overrides for granting and revoking automatic badges", () => {
    expect(meetsBadgeRule("regular", standing({ sessions: 0 }), 3)).toBe(false);
    expect(hasBadge("regular", standing({ sessions: 0 }), 3, true)).toBe(true);
    expect(hasBadge("regular", standing({ sessions: 5 }), 3, false)).toBe(false);
  });
});

describe("a client's badges", () => {
  it("lists the earned ones, disabled badges and tags included right", () => {
    const earned = earnedBadges(settings, standing({ sessions: 11, paidPlan: true }), [{ name: { en: "Family" }, color: "amber" }], "en");
    expect(earned.map((badge) => badge.name)).toEqual(["Regular", "Loyal", "Premium", "Family"]);
    expect(earned.find((badge) => badge.kind === "tag")?.color).toBe("amber");
  });

  it("leaves out a disabled badge and uses the language", () => {
    const off = settings.map((item) => (item.kind === "regular" ? { ...item, enabled: false } : item));
    const earned = earnedBadges(off, standing({ sessions: 10 }), [], "hi");
    expect(earned.map((badge) => badge.name)).toEqual(["निष्ठावान"]);
  });

  it("respects owner overrides when computing earned badges", () => {
    const earned = earnedBadges(settings, standing({ sessions: 5 }), [], "en", { regular: false, premium: true });
    expect(earned.map((badge) => badge.name)).toEqual(["Premium"]);
  });

  it("computes standing from subscription plans", () => {
    const now = Date.parse("2026-11-12T00:00:00Z");
    const result = standingFromPlans(
      2,
      [
        { status: "active", paidBy: "online", startsAt: "2026-08-01T00:00:00Z", endsAt: "2027-02-01T00:00:00Z" },
        { status: "cancelled", paidBy: "free", startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-03-01T00:00:00Z" },
      ],
      now,
    );
    expect(result).toMatchObject({ sessions: 2, paidPlan: true, renewed: true });
  });

  it("leaves out credits given without a plan: they make no one Premium or Long-term", () => {
    const now = Date.parse("2026-11-12T00:00:00Z");
    const credits = { status: "active", paidBy: "outside", kind: "credits", startsAt: "2025-01-01T00:00:00Z", endsAt: "2027-02-01T00:00:00Z" };
    expect(standingFromPlans(0, [credits, { ...credits }], now)).toEqual({ sessions: 0, paidPlan: false, planMonths: 0, renewed: false });
    const plan = { status: "active", paidBy: "online", kind: "plan", startsAt: "2026-08-01T00:00:00Z", endsAt: "2027-02-01T00:00:00Z" };
    expect(standingFromPlans(0, [plan, credits], now)).toMatchObject({ paidPlan: true, renewed: false });
  });
});

describe("the next badge", () => {
  it("is the nearest unearned session badge", () => {
    expect(nextBadge(settings, standing({ sessions: 1 }), "en")).toMatchObject({ name: "Regular", have: 1, need: 3 });
    expect(nextBadge(settings, standing({ sessions: 5 }), "en")).toMatchObject({ name: "Loyal", have: 5, need: 10 });
    expect(nextBadge(settings, standing({ sessions: 12 }), "en")).toBeNull();
    expect(nextBadge(settings, standing({ sessions: 1 }), "en", { regular: true })).toMatchObject({ name: "Loyal", have: 1, need: 10 });
  });
});
