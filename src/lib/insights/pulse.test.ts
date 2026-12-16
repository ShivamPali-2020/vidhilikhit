import { describe, expect, it } from "vitest";
import type { AttentionItem, PulseInsights } from "@/types";
import { isSeen, markSeen, paceView, parseSeen, pulseMetrics, pulseSummary, seenKey, visitRate } from "./pulse";

const pulse = (over: Partial<PulseInsights> = {}): PulseInsights => ({
  owner: true,
  exact: true,
  now: { visitors: 1240, signedIn: 86, bookings: 24, fromVisits: 18, sessions: 19, money: 4_230_000 },
  before: { visitors: 1290, signedIn: 70, bookings: 20, fromVisits: 12, sessions: 18, money: 3_580_000 },
  series: [
    { bucket: "2026-12-01", visitors: 40, bookings: 1, sessions: 0, money: 150_000 },
    { bucket: "2026-12-02", visitors: 60, bookings: 2, sessions: 1, money: 0 },
  ],
  tests: 0,
  pace: null,
  best: { bookings: false, money: false, visitorsDay: null },
  since: "2026-12-01",
  ...over,
});

const format = { count: (value: number) => value.toLocaleString("en-IN"), money: (paise: number) => `₹${paise / 100}` };

describe("the Pulse numbers", () => {
  it("leads with money for owners, in a fixed order, each opening its list", () => {
    const metrics = pulseMetrics(pulse());
    expect(metrics.map((metric) => metric.key)).toEqual(["money", "bookings", "sessions", "visitors", "signedIn", "rate"]);
    expect(metrics.map((metric) => metric.list)).toEqual(["money", "bookings", "sessions", "visits", "signedIn", "fromVisits"]);
    expect(metrics[0]).toMatchObject({ now: 4_230_000, before: 3_580_000, series: [150_000, 0] });
  });

  it("leads with bookings for the team, who see no money", () => {
    const team = pulse({ owner: false, now: { ...pulse().now, money: null }, before: { ...pulse().before, money: null } });
    expect(pulseMetrics(team)[0]?.key).toBe("bookings");
    expect(pulseMetrics(team).some((metric) => metric.key === "money")).toBe(false);
  });

  it("works out the visit → booking rate, and leaves out what can't be counted", () => {
    expect(visitRate(18, 1240)).toBe(1.5);
    expect(visitRate(3, 0)).toBeNull();
    const rate = pulseMetrics(pulse()).find((metric) => metric.key === "rate");
    expect(rate).toMatchObject({ now: 1.5, before: 0.9 });
    const old = pulse({ exact: false, now: { ...pulse().now, signedIn: null, visitors: 0 } });
    expect(pulseMetrics(old).map((metric) => metric.key)).toEqual(["money", "bookings", "sessions", "visitors"]);
  });

  it("marks the best ever", () => {
    const metrics = pulseMetrics(pulse({ best: { bookings: true, money: false, visitorsDay: { day: "2026-12-02", visitors: 60 } } }));
    expect(metrics.filter((metric) => metric.best).map((metric) => metric.key)).toEqual(["bookings", "visitors"]);
  });
});

describe("On pace for", () => {
  it("splits the bar into received, waiting and expected, with the goal on it", () => {
    const view = paceView({ received: 4_200_000, waiting: 900_000, expected: 700_000, daysLeft: 12, goal: 6_000_000, total: 5_800_000 });
    expect(view.parts.map((part) => part.width)).toEqual([70, 15, 11.7]);
    expect(view.goalAt).toBe(100);
    expect(view).toMatchObject({ status: "short", short: 200_000 });
  });

  it("is on track once the pace reaches the goal, and reached once the money has", () => {
    expect(paceView({ received: 100, waiting: 0, expected: 900, daysLeft: 3, goal: 1000, total: 1000 }).status).toBe("onTrack");
    const reached = paceView({ received: 1200, waiting: 0, expected: null, daysLeft: 3, goal: 1000, total: 1200 });
    expect(reached.status).toBe("reached");
    expect(reached.goalAt).toBe(83.3);
  });

  it("has no goal status without a goal, and never divides by nothing", () => {
    const view = paceView({ received: 0, waiting: 0, expected: null, daysLeft: 0, goal: null, total: 0 });
    expect(view).toMatchObject({ status: "none", goalAt: null, short: 0 });
    expect(view.parts.every((part) => part.width === 0)).toBe(true);
  });
});

describe("the summary in plain words", () => {
  it("says how bookings went, then requests waiting, at most three sentences", () => {
    const requests: AttentionItem[] = [{ key: "requests", kind: "todo", value: 2, hours: 31 }];
    expect(pulseSummary(pulse(), requests, format)).toEqual([
      { key: "bookingsUp", values: { bookings: "24", percent: 20 } },
      { key: "requestsWaiting", values: { count: "2" } },
    ]);
  });

  it("leads with a record, and says the pace against the goal (owners, this month)", () => {
    const summary = pulseSummary(
      pulse({
        best: { bookings: true, money: true, visitorsDay: null },
        pace: { received: 4_200_000, waiting: 900_000, expected: 700_000, daysLeft: 12, goal: 6_000_000, total: 5_800_000 },
      }),
      [{ key: "requests", kind: "todo", value: 1 }],
      format,
    );
    expect(summary).toEqual([
      { key: "bestBookings", values: { bookings: "24" } },
      { key: "goalShort", values: { short: "₹2000", days: 12 } },
      { key: "requestWaiting", values: { count: "1" } },
    ]);
  });

  it("calls small moves steady, notices big moves in visitors, and says nothing for an empty period", () => {
    const steady = pulse({ now: { ...pulse().now, bookings: 21, visitors: 600 } });
    expect(pulseSummary(steady, [], format)).toEqual([
      { key: "bookingsSteady", values: { bookings: "21" } },
      { key: "visitorsDown", values: { visitors: "600", percent: 53 } },
    ]);
    const empty = pulse({ now: { visitors: 0, signedIn: 0, bookings: 0, fromVisits: 0, sessions: 0, money: 0 }, before: { visitors: 0, signedIn: 0, bookings: 0, fromVisits: 0, sessions: 0, money: 0 } });
    expect(pulseSummary(empty, [], format)).toEqual([]);
  });
});

describe("Got it on a warning, in this browser", () => {
  const failures: AttentionItem = { key: "failures", kind: "warning", value: 9, usual: 3 };
  const now = Date.UTC(2026, 11, 16);

  it("hides a warning for 7 days, unless it gets worse", () => {
    const seen = markSeen({}, failures, now);
    expect(isSeen(seen, failures, now + 6 * 86_400_000)).toBe(true);
    expect(isSeen(seen, failures, now + 8 * 86_400_000)).toBe(false);
    expect(isSeen(seen, { ...failures, value: 12 }, now + 86_400_000)).toBe(false);
    expect(isSeen(seen, { ...failures, value: 5 }, now + 86_400_000)).toBe(true);
  });

  it("counts fewer visitors as worse, and tells quiet sources apart", () => {
    const visitors: AttentionItem = { key: "visitors", kind: "warning", value: 40, usual: 90 };
    const seen = markSeen({}, visitors, now);
    expect(isSeen(seen, { ...visitors, value: 30 }, now + 1)).toBe(false);
    expect(isSeen(seen, { ...visitors, value: 50 }, now + 1)).toBe(true);
    expect(seenKey({ key: "source", source: "instagram" })).toBe("source:instagram");
    const quiet = markSeen({}, { key: "source", kind: "warning", value: 14, source: "instagram" }, now);
    expect(isSeen(quiet, { key: "source", kind: "warning", value: 14, source: "google" }, now + 1)).toBe(false);
  });

  it("never hides a to-do, drops what's past its week, and reads broken storage as nothing", () => {
    const todo: AttentionItem = { key: "requests", kind: "todo", value: 1 };
    expect(isSeen(markSeen({}, todo, now), todo, now + 1)).toBe(false);
    const old = markSeen({}, failures, now - 8 * 86_400_000);
    expect(Object.keys(markSeen(old, { key: "visitors", kind: "warning", value: 1 }, now))).toEqual(["visitors"]);
    expect(parseSeen("not json")).toEqual({});
    expect(parseSeen("[1,2]")).toEqual({});
    expect(parseSeen('{"a":{"until":5,"value":1},"b":{"until":"x"},"c":null}')).toEqual({ a: { until: 5, value: 1 } });
  });
});
