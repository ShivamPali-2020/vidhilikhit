import { describe, expect, it } from "vitest";
import { formatClockTime } from "./format";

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
