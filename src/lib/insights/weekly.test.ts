import { describe, expect, it } from "vitest";
import type { WeeklyInsights } from "@/types";
import { changePercent, findingAbout, lastWeek, quietWeek, weeklyDue, weeklyFindings, weeklyPath, weeklyTodos } from "./weekly";

const week = (over: Partial<WeeklyInsights> = {}): WeeklyInsights => ({
  exact: true,
  now: { bookings: 0, money: 0, visitors: 0, newClients: 0 },
  before: { bookings: 0, money: 0, visitors: 0, newClients: 0 },
  best: { bookings: false, money: false },
  sources: [],
  offers: [],
  failures: { week: 0, usual: 0 },
  drifting: { now: 0, before: 0 },
  todo: { requests: 0, refunds: 0, interested: 0, ending: 0, drifting: 0 },
  ...over,
});

describe("the Monday email's week", () => {
  it("is last Monday to Sunday, India time, whatever day it is", () => {
    const expected = { monday: "2026-12-07", sunday: "2026-12-13", from: "2026-12-06T18:30:00.000Z", to: "2026-12-13T18:30:00.000Z" };
    expect(lastWeek(Date.parse("2026-12-14T08:00:00+05:30"))).toEqual(expected);
    // Monday 00:10 India time is still that Monday (UTC says Sunday).
    expect(lastWeek(Date.parse("2026-12-14T00:10:00+05:30"))).toEqual(expected);
    expect(lastWeek(Date.parse("2026-12-20T23:59:00+05:30"))).toEqual(expected);
    expect(lastWeek(Date.parse("2026-12-21T00:00:00+05:30")).monday).toBe("2026-12-14");
  });

  it("is due on Monday from 8:00 India time until midnight", () => {
    expect(weeklyDue(Date.parse("2026-12-14T07:59:00+05:30"))).toBe(false);
    expect(weeklyDue(Date.parse("2026-12-14T08:00:00+05:30"))).toBe(true);
    expect(weeklyDue(Date.parse("2026-12-14T23:59:00+05:30"))).toBe(true);
    expect(weeklyDue(Date.parse("2026-12-15T08:00:00+05:30"))).toBe(false);
    expect(weeklyDue(Date.parse("2026-12-13T09:00:00+05:30"))).toBe(false);
  });

  it("says a week with nothing at all was quiet", () => {
    expect(quietWeek(week())).toBe(true);
    expect(quietWeek(week({ now: { bookings: 0, money: 0, visitors: 4, newClients: 0 } }))).toBe(false);
  });
});

describe("the Monday email's findings", () => {
  it("finds nothing in a thin week", () => {
    expect(weeklyFindings(week({ now: { bookings: 2, money: 220_000, visitors: 10, newClients: 1 }, before: { bookings: 1, money: 200_000, visitors: 9, newClients: 1 } }))).toEqual([]);
    expect(changePercent(3, 0)).toBeNull();
    expect(changePercent(15, 10)).toBe(50);
  });

  it("names the number that moved most, up or down", () => {
    const moved = week({ now: { bookings: 10, money: 1_000_000, visitors: 40, newClients: 2 }, before: { bookings: 5, money: 900_000, visitors: 100, newClients: 2 } });
    expect(weeklyFindings(moved)).toEqual([{ key: "up", metric: "bookings", now: 10, before: 5, percent: 100 }]);
    const down = week({ now: { bookings: 5, money: 0, visitors: 40, newClients: 0 }, before: { bookings: 5, money: 0, visitors: 100, newClients: 0 } });
    expect(weeklyFindings(down)).toEqual([{ key: "down", metric: "visitors", now: 40, before: 100, percent: 60 }]);
  });

  it("puts a best week and failures first, keeps three, and doesn't repeat a best week as a rise", () => {
    const busy = week({
      now: { bookings: 12, money: 2_400_000, visitors: 300, newClients: 6 },
      before: { bookings: 6, money: 1_000_000, visitors: 290, newClients: 5 },
      best: { bookings: false, money: true },
      failures: { week: 6, usual: 2 },
      offers: [{ name: "Diwali", code: "DIWALI", uses: 5, newClients: 3 }],
      sources: [{ key: "instagram", bookings: 4 }],
      drifting: { now: 9, before: 5 },
    });
    expect(weeklyFindings(busy)).toEqual([
      { key: "bestMoney", paise: 2_400_000 },
      { key: "failures", count: 6, usual: 2 },
      { key: "offer", name: "Diwali", code: "DIWALI", count: 3 },
    ]);
    const all = weeklyFindings(busy, 10).map((finding) => finding.key);
    // Money's rise is the best week; bookings' rise (100%) is the move kept.
    expect(all).toEqual(["bestMoney", "failures", "offer", "up", "source", "drifting"]);
  });

  it("opens each finding's own tab for that week", () => {
    const range = lastWeek(Date.parse("2026-12-14T08:00:00+05:30"));
    expect(weeklyPath(range, findingAbout({ key: "bestMoney", paise: 1 }))).toBe("/dashboard/insights/?tab=revenue&period=custom&from=2026-12-07&to=2026-12-13");
    expect(findingAbout({ key: "up", metric: "visitors", now: 1, before: 1, percent: 1 })).toBe("visitors");
    expect(findingAbout({ key: "source", source: "google", count: 2 })).toBe("source");
  });
});

describe("the Monday email's to-dos", () => {
  it("lists those with anything in them, most urgent first", () => {
    expect(weeklyTodos({ requests: 0, refunds: 1, interested: 3, ending: 0, drifting: 7 })).toEqual([
      { key: "refunds", count: 1, path: "/dashboard/" },
      { key: "interested", count: 3, path: "/dashboard/insights/?tab=journey&period=month" },
      { key: "drifting", count: 7, path: "/dashboard/insights/?tab=clients&period=month" },
    ]);
    expect(weeklyTodos({ requests: 0, refunds: 0, interested: 0, ending: 0, drifting: 0 })).toEqual([]);
  });
});
