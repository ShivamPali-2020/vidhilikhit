import { describe, expect, it } from "vitest";
import { addDays, isValidTimeZone, localDateKey, utcOffsetSeconds, weekdayOf, zonedTimeToUtc } from "./time";

describe("time zones", () => {
  it("converts Indian Standard Time", () => {
    expect(zonedTimeToUtc("1990-05-12", "14:30", "Asia/Kolkata").toISOString()).toBe("1990-05-12T09:00:00.000Z");
  });

  it("uses India's wartime offset (+6:30) for 1943", () => {
    expect(utcOffsetSeconds(zonedTimeToUtc("1943-06-01", "12:00", "Asia/Kolkata"), "Asia/Kolkata")).toBe(6.5 * 3600);
  });

  it("follows daylight saving time abroad", () => {
    expect(zonedTimeToUtc("2024-07-04", "09:00", "America/New_York").toISOString()).toBe("2024-07-04T13:00:00.000Z");
    expect(zonedTimeToUtc("2024-01-04", "09:00", "America/New_York").toISOString()).toBe("2024-01-04T14:00:00.000Z");
  });

  it("reads local dates and weekdays", () => {
    expect(localDateKey(new Date("2026-10-24T20:00:00Z"), "Asia/Kolkata")).toBe("2026-10-25");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekdayOf("2026-10-25")).toBe(0);
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});
