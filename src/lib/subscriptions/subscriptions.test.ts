import { describe, expect, it } from "vitest";
import type { LineBalance } from "@/types";
import { creditsLeft, creditWindowEnd, daysLeft, lineBalance, pickCredit, subscriptionState, type CreditSource } from "./credits";
import { cleanPlanLines, cleanSnapshot, cleanValidity, lastDayOf, planEndsAt, planWordsIn, planWorth, planWorthPaise, totalCredits } from "./plans";

const line = (id: string, services: string[], left: number, total = left): LineBalance => ({ id, services, total, adjusted: 0, waiting: 0, used: total - left, left });

describe("a plan's lines", () => {
  it("keep only lines that make sense, with unique ids", () => {
    const known = new Set(["birth-chart", "match-making", "career"]);
    expect(
      cleanPlanLines(
        [
          { id: "l1", services: ["birth-chart", "birth-chart"], credits: 5 },
          { id: "l2", services: ["career", "match-making", "gone"], credits: 3 },
          { id: "l1", services: ["career"], credits: 1 },
          { id: "l3", services: ["career"], credits: 0 },
          { id: "l4", services: [], credits: 2 },
          { id: "Bad Id", services: ["career"], credits: 2 },
        ],
        known,
      ),
    ).toEqual([
      { id: "l1", services: ["birth-chart"], credits: 5 },
      { id: "l2", services: ["career", "match-making"], credits: 3 },
    ]);
    expect(totalCredits(cleanPlanLines([{ id: "a", services: ["x"], credits: 5 }, { id: "b", services: ["y"], credits: 5 }]))).toBe(10);
  });

  it("and a validity of days or months", () => {
    expect(cleanValidity({ count: 6, unit: "months" })).toEqual({ count: 6, unit: "months" });
    expect(cleanValidity({ count: 37, unit: "months" })).toBeNull();
    expect(cleanValidity({ count: 30, unit: "weeks" })).toBeNull();
  });

  it("a subscription's copy reads back, and words fall back to English", () => {
    const snapshot = cleanSnapshot({ name: { en: "Gold", mr: "सुवर्ण" }, lines: [{ id: "l1", services: ["career"], credits: 2 }], validity: { count: 6, unit: "months" } });
    expect(snapshot?.lines).toHaveLength(1);
    expect(planWordsIn(snapshot?.name, "mr")).toBe("सुवर्ण");
    expect(planWordsIn(snapshot?.name, "hi")).toBe("Gold");
    expect(cleanSnapshot({ name: { en: "Gold" }, lines: [], validity: { count: 6, unit: "months" } })).toBeNull();
  });
});

describe("a plan's Worth", () => {
  const prices = new Map([
    ["birth-chart", 329_900],
    ["match-making", 219_900],
    ["career", 329_900],
    ["prasna", 159_900],
  ]);

  it("prices each line's credits, a pool at its cheapest consultation", () => {
    const worth = planWorthPaise(
      [
        { id: "l1", services: ["birth-chart"], credits: 5 },
        { id: "l2", services: ["match-making"], credits: 5 },
        { id: "l3", services: ["career", "prasna"], credits: 2 },
      ],
      prices,
    );
    expect(worth).toBe(5 * 329_900 + 5 * 219_900 + 2 * 159_900);
  });

  it("is null when nothing can be priced", () => {
    expect(planWorthPaise([{ id: "l1", services: ["gone"], credits: 2 }], prices)).toBeNull();
  });

  it("planWorth prefers Siddhesh's typed Worth, and falls back to today's prices", () => {
    const lines = [{ id: "l1", services: ["birth-chart"], credits: 2 }];
    // A typed override (even 0) wins over the suggestion.
    expect(planWorth(499_900, lines, prices)).toBe(499_900);
    expect(planWorth(0, lines, prices)).toBe(0);
    // No override: the suggestion from today's prices.
    expect(planWorth(null, lines, prices)).toBe(2 * 329_900);
    expect(planWorth(undefined, [{ id: "l1", services: ["gone"], credits: 2 }], prices)).toBeNull();
  });
});

describe("when a subscription ends", () => {
  it("adds months keeping the day, or the month's last day", () => {
    expect(new Date(planEndsAt("2026-05-12", { count: 6, unit: "months" })).toISOString()).toBe("2026-11-11T18:30:00.000Z");
    expect(lastDayOf(planEndsAt("2026-05-12", { count: 6, unit: "months" }))).toBe("2026-11-11");
    expect(lastDayOf(planEndsAt("2026-08-31", { count: 6, unit: "months" }))).toBe("2027-02-27");
    expect(lastDayOf(planEndsAt("2027-08-31", { count: 6, unit: "months" }))).toBe("2028-02-28");
  });

  it("adds days", () => {
    expect(lastDayOf(planEndsAt("2026-11-12", { count: 30, unit: "days" }))).toBe("2026-12-11");
  });
});

describe("credits", () => {
  it("are what's given less what requests and sessions hold", () => {
    expect(lineBalance({ line_id: "l1", services: ["career"], credits: 10, adjusted: 1, waiting: 1, used: 5 })).toEqual({
      id: "l1",
      services: ["career"],
      total: 11,
      adjusted: 1,
      waiting: 1,
      used: 5,
      left: 5,
    });
    expect(creditsLeft([line("a", ["x"], 2), line("b", ["y"], 3)])).toBe(5);
  });

  it("say where a subscription stands and how many days are left", () => {
    const now = Date.parse("2026-11-12T06:00:00Z");
    const at = (startsAt: string, endsAt: string, status = "active") => subscriptionState({ status, startsAt, endsAt }, now);
    expect(at("2026-11-01T00:00:00Z", "2027-05-01T00:00:00Z")).toBe("active");
    expect(at("2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z")).toBe("ending");
    expect(at("2026-12-01T00:00:00Z", "2027-05-01T00:00:00Z")).toBe("upcoming");
    expect(at("2026-05-01T00:00:00Z", "2026-11-01T00:00:00Z")).toBe("ended");
    expect(at("2026-11-01T00:00:00Z", "2027-05-01T00:00:00Z", "cancelled")).toBe("cancelled");
    expect(daysLeft("2026-11-14T06:00:00Z", now)).toBe(2);
    expect(daysLeft("2026-11-01T00:00:00Z", now)).toBe(0);
  });
});

describe("picking a credit for a booking", () => {
  const gold: CreditSource = {
    id: "gold",
    status: "active",
    startsAt: "2026-11-01T00:00:00Z",
    endsAt: "2027-05-01T00:00:00Z",
    lines: [line("pool", ["career", "prasna"], 2), line("career", ["career"], 1)],
  };
  const silver: CreditSource = { id: "silver", status: "active", startsAt: "2026-10-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z", lines: [line("career", ["career"], 1)] };
  const at = "2026-11-20T05:00:00Z";

  it("uses the subscription ending soonest, and a line for that consultation before a pool", () => {
    expect(pickCredit([gold, silver], "career", at)).toEqual({ choice: { subscriptionId: "silver", lineId: "career" } });
    expect(pickCredit([gold], "career", at)).toEqual({ choice: { subscriptionId: "gold", lineId: "career" } });
    expect(pickCredit([gold], "prasna", at)).toEqual({ choice: { subscriptionId: "gold", lineId: "pool" } });
  });

  it("says why none applies", () => {
    expect(pickCredit([], "career", at)).toEqual({ reason: "no_plan" });
    expect(pickCredit([gold], "match-making", at)).toEqual({ reason: "not_covered" });
    expect(pickCredit([{ ...silver, lines: [line("career", ["career"], 0, 2)] }], "career", at)).toEqual({ reason: "used_up" });
    expect(pickCredit([silver], "career", "2027-01-05T05:00:00Z")).toEqual({ reason: "after_end", endsAt: silver.endsAt });
    expect(pickCredit([silver], "career", "2026-09-05T05:00:00Z")).toEqual({ reason: "before_start" });
    expect(pickCredit([{ ...gold, status: "cancelled" }], "career", at)).toEqual({ reason: "no_plan" });
  });

  it("knows the last time a credit can be used", () => {
    const now = Date.parse("2026-11-12T00:00:00Z");
    expect(creditWindowEnd([gold, silver], "career", now)).toBe(Date.parse(gold.endsAt));
    expect(creditWindowEnd([silver], "match-making", now)).toBeNull();
  });
});
