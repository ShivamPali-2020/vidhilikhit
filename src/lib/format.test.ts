import { describe, expect, it } from "vitest";
import { formatClockTime, formatPeriodTitle } from "./format";

describe("formatClockTime", () => {
  const period = { am: "AM", pm: "PM" };

  it("turns a 24-hour birth time into a 12-hour one with AM/PM", () => {
    expect(formatClockTime("20:30", period)).toBe("8:30 PM");
    expect(formatClockTime("01:30", period)).toBe("1:30 AM");
    expect(formatClockTime("09:05", period)).toBe("9:05 AM");
  });

  it("shows midnight as 12 AM and noon as 12 PM", () => {
    expect(formatClockTime("00:15", period)).toBe("12:15 AM");
    expect(formatClockTime("12:00", period)).toBe("12:00 PM");
  });
});

describe("formatPeriodTitle", () => {
  it("dates a day, a week and a month with the year and Western digits in every language", () => {
    expect(formatPeriodTitle("today", "2026-12-17", "2026-12-17", "en")).toBe("17 December 2026");
    expect(formatPeriodTitle("tomorrow", "2026-12-18", "2026-12-18", "hi")).toBe("18 दिसंबर 2026");
    expect(formatPeriodTitle("today", "2026-12-17", "2026-12-17", "mr")).toBe("17 डिसेंबर 2026");
    expect(formatPeriodTitle("weekly", "2026-12-14", "2026-12-20", "en")).toBe("14–20 December 2026");
    expect(formatPeriodTitle("weekly", "2026-12-28", "2027-01-03", "mr")).toBe("28 डिसेंबर 2026 – 3 जानेवारी 2027");
    expect(formatPeriodTitle("monthly", "2026-12-01", "2026-12-31", "hi")).toBe("दिसंबर 2026");
  });
});
