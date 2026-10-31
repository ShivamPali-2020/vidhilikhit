import { describe, expect, it } from "vitest";
import { bookingConfig } from "../../config/booking.config";
import { dayHoursProblem, rowFromSettings, settingsFromRow, settingsOf, timeOffBusy, withSettings } from "./availability";

const row = {
  hours: [[], [["10:00", "13:00"]], [["10:00", "13:00"], ["17:00", "20:00"]], [], [], [], []],
  gap_minutes: 15,
  step_minutes: 20,
  min_notice_minutes: 120,
  max_days_ahead: 14,
};

describe("availability settings", () => {
  it.each([
    [[], null],
    [[["10:00", "13:00"], ["13:00", "20:00"]], null],
    [[["10:00", "10:00"]], "order"],
    [[["17:00", "20:00"], ["10:00", "13:00"]], "overlap"],
    [[["10:00", "13:00"], ["12:30", "14:00"]], "overlap"],
    [[["9:00", "13:00"]], "time"],
    [[["10:00", "24:00"]], "time"],
    [Array.from({ length: 7 }, (_, i) => [`${10 + i}:00`, `${10 + i}:30`] as const), "many"],
  ] as const)("checks one day's hours: %j → %s", (day, problem) => {
    expect(dayHoursProblem(day)).toBe(problem);
  });

  it("reads a saved row and writes it back the same", () => {
    const settings = settingsFromRow(row);
    expect(settings).toEqual({ hours: row.hours, gapMinutes: 15, stepMinutes: 20, minNoticeMinutes: 120, maxDaysAhead: 14 });
    expect(rowFromSettings(settings!)).toEqual(row);
  });

  it.each([
    ["no row", undefined],
    ["six days", { ...row, hours: row.hours.slice(1) }],
    ["a bad day", { ...row, hours: [[["13:00", "10:00"]], [], [], [], [], [], []] }],
    ["an odd step", { ...row, step_minutes: 25 }],
    ["a long gap", { ...row, gap_minutes: 121 }],
    ["no bookable days", { ...row, max_days_ahead: 0 }],
    ["a fraction", { ...row, min_notice_minutes: 1.5 }],
  ])("ignores %s", (_, value) => {
    expect(settingsFromRow(value)).toBeNull();
  });

  it("lays saved settings over the config and leaves the policy alone", () => {
    const rules = withSettings(bookingConfig, settingsFromRow(row));
    expect(rules).toMatchObject({ gapMinutes: 15, stepMinutes: 20, maxDaysAhead: 14, holdMinutes: bookingConfig.holdMinutes, refunds: bookingConfig.refunds });
    expect(withSettings(bookingConfig, null)).toBe(bookingConfig);
    expect(settingsOf(rules)).toEqual(settingsFromRow(row));
  });

  it("turns time off into busy stretches", () => {
    expect(timeOffBusy([{ startsAt: "2026-11-03T04:30:00Z", endsAt: "2026-11-03T07:30:00Z" }])).toEqual([
      { start: Date.parse("2026-11-03T04:30:00Z"), end: Date.parse("2026-11-03T07:30:00Z") },
    ]);
  });
});
