import { describe, expect, it } from "vitest";
import type { UrgentFacts } from "@/types";
import { isNight, urgentAlerts } from "./urgent";

const NOON = Date.parse("2026-12-17T12:00:00+05:30");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const facts = (over: Partial<UrgentFacts> = {}, quiet: Partial<UrgentFacts["quiet"]> = {}): UrgentFacts => ({
  failing: [],
  paid: 0,
  expiring: [],
  ...over,
  quiet: {
    lastId: null,
    lastAt: null,
    keptFrom: null,
    recent: 0,
    usualGapHours: null,
    visitsFrom: null,
    visitorsSince: 0,
    daysSince: null,
    usualVisitors: 0,
    ...quiet,
  },
});

/** Bookings for months, one a day usually, the last `days` ago; visitors counted for 70 days. */
const quietFacts = (days: number, visitorsPerDay = 10, usualVisitors = 10) =>
  facts(
    {},
    {
      lastId: "b-last",
      lastAt: new Date(NOON - days * DAY).toISOString(),
      keptFrom: new Date(NOON - 200 * DAY).toISOString(),
      recent: 40,
      usualGapHours: 24,
      visitsFrom: "2026-10-01",
      visitorsSince: visitorsPerDay * days,
      daysSince: days,
      usualVisitors,
    },
  );

describe("urgent pushes", () => {
  it("knows night is 10 pm to 7 am India time", () => {
    expect(isNight(Date.parse("2026-12-17T21:59:00+05:30"))).toBe(false);
    expect(isNight(Date.parse("2026-12-17T22:00:00+05:30"))).toBe(true);
    expect(isNight(Date.parse("2026-12-18T06:59:00+05:30"))).toBe(true);
    expect(isNight(Date.parse("2026-12-18T07:00:00+05:30"))).toBe(false);
  });

  it("pushes a gateway failing for several people with nobody paying, once in 3 hours", () => {
    const failing = facts({ failing: [{ gateway: "phonepe", failed: 4, people: 3 }, { gateway: "cashfree", failed: 3, people: 1 }] });
    expect(urgentAlerts(failing, NOON)).toEqual([{ kind: "failing", key: `phonepe|${Math.floor(NOON / (3 * HOUR))}`, gateway: "phonepe", failed: 4, people: 3 }]);
    expect(urgentAlerts(failing, NOON, ["phonepe"])).toEqual([]);
    expect(urgentAlerts({ ...failing, paid: 1 }, NOON)).toEqual([]);
    expect(urgentAlerts(facts({ failing: [{ gateway: "phonepe", failed: 2, people: 2 }] }), NOON)).toEqual([]);
  });

  it("pushes a request about to expire at any hour, and holds the rest at night", () => {
    const request = { id: "b-1", name: "Asha Patil", service: "career-consultation", startsAt: "2026-12-18T05:00:00Z", confirmBy: "2026-12-18T03:00:00Z" };
    const both = facts({ expiring: [request], failing: [{ gateway: "razorpay", failed: 5, people: 4 }] });
    const night = Date.parse("2026-12-18T02:00:00+05:30");
    expect(urgentAlerts(both, night)).toEqual([{ kind: "expiring", key: "b-1", ...request }]);
    expect(urgentAlerts(both, NOON).map((alert) => alert.kind)).toEqual(["expiring", "failing"]);
  });

  it("pushes no bookings for unusually long while visitors keep coming, once per quiet stretch", () => {
    expect(urgentAlerts(quietFacts(4), NOON)).toEqual([{ kind: "quiet", key: "b-last", days: 4, lastAt: new Date(NOON - 4 * DAY).toISOString() }]);
    // Three days or less, or within three usual gaps, is normal.
    expect(urgentAlerts(quietFacts(2.9), NOON)).toEqual([]);
    const slow = quietFacts(4);
    slow.quiet.usualGapHours = 40;
    expect(urgentAlerts(slow, NOON)).toEqual([]);
    // Visitors stopped too: that's a quiet site, not a broken booking page.
    expect(urgentAlerts(quietFacts(4, 3, 10), NOON)).toEqual([]);
  });

  it("waits for 8 weeks of bookings, at least one a week, before calling a stretch quiet", () => {
    const young = quietFacts(5);
    young.quiet.keptFrom = new Date(NOON - 30 * DAY).toISOString();
    expect(urgentAlerts(young, NOON)).toEqual([]);
    const rare = quietFacts(5);
    rare.quiet.recent = 5;
    expect(urgentAlerts(rare, NOON)).toEqual([]);
    // Without 8 weeks of visitors counted, bookings alone decide.
    const noVisits = quietFacts(5, 0, 0);
    noVisits.quiet.visitsFrom = "2026-12-01";
    expect(urgentAlerts(noVisits, NOON).map((alert) => alert.kind)).toEqual(["quiet"]);
  });
});
