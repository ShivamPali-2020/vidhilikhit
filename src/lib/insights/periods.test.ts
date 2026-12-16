import { describe, expect, it } from "vitest";
import { bucketsOf, change, periodRange, unitFor } from "./periods";

/** Monday 15 December 2026, 10:30 am IST. */
const NOW = Date.parse("2026-12-15T10:30:00+05:30");

describe("periodRange", () => {
  it("this month so far, against the same days of last month, by day", () => {
    expect(periodRange("month", NOW)).toEqual({
      from: "2026-11-30T18:30:00.000Z",
      to: "2026-12-15T05:00:00.000Z",
      prevFrom: "2026-10-31T18:30:00.000Z",
      prevTo: "2026-11-15T05:00:00.000Z",
      unit: "day",
    });
  });

  it("last month whole, against the month before", () => {
    expect(periodRange("lastMonth", NOW)).toMatchObject({ from: "2026-10-31T18:30:00.000Z", to: "2026-11-30T18:30:00.000Z", prevFrom: "2026-09-30T18:30:00.000Z", unit: "day" });
  });

  it("the financial year from 1 April, by month; 90 days by week; 12 months from the first of the month", () => {
    expect(periodRange("year", NOW)).toMatchObject({ from: "2026-03-31T18:30:00.000Z", prevFrom: "2025-03-31T18:30:00.000Z", unit: "month" });
    expect(periodRange("year", Date.parse("2027-02-01T10:00:00+05:30")).from).toBe("2026-03-31T18:30:00.000Z");
    expect(periodRange("90d", NOW)).toMatchObject({ from: "2026-09-16T18:30:00.000Z", unit: "week" });
    expect(periodRange("12m", NOW)).toMatchObject({ from: "2025-12-31T18:30:00.000Z", prevFrom: "2024-12-31T18:30:00.000Z", unit: "month" });
  });

  it("custom dates include both days, never run backwards, and stop at two years", () => {
    expect(periodRange("custom", NOW, { from: "2026-12-01", to: "2026-12-07" })).toMatchObject({
      from: "2026-11-30T18:30:00.000Z",
      to: "2026-12-07T18:30:00.000Z",
      prevFrom: "2026-11-23T18:30:00.000Z",
      prevTo: "2026-11-30T18:30:00.000Z",
    });
    expect(periodRange("custom", NOW, { from: "2026-12-10", to: "2026-12-01" })).toMatchObject({ from: "2026-11-30T18:30:00.000Z", to: "2026-12-10T18:30:00.000Z" });
    const long = periodRange("custom", NOW, { from: "2020-01-01", to: "2026-12-01" });
    expect((Date.parse(long.to) - Date.parse(long.from)) / 86_400_000).toBe(731);
  });
});

describe("buckets", () => {
  it("lists every day, Monday-started week or month, as the database names them", () => {
    expect(bucketsOf(periodRange("custom", NOW, { from: "2026-12-01", to: "2026-12-03" }))).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(bucketsOf({ from: "2026-11-30T18:30:00.000Z", to: "2026-12-31T18:30:00.000Z", unit: "week" })).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(bucketsOf(periodRange("year", NOW))).toHaveLength(9);
    expect(unitFor(0, 30 * 86_400_000)).toBe("day");
  });

  it("works out the change from before", () => {
    expect(change(12, 10)).toBe(20);
    expect(change(5, 10)).toBe(-50);
    expect(change(3, 0)).toBeNull();
  });
});
