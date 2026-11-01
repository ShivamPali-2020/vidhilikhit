import { describe, expect, it } from "vitest";
import { siderealLongitude } from "./positions";
import { findMoonRashi } from "./rashi-finder";
import { zonedTimeToUtc } from "./time";
import { rashiOf } from "./zodiac";

const IST = "Asia/Kolkata";
const moonAt = (date: string, time: string, zone = IST) => rashiOf(siderealLongitude("moon", zonedTimeToUtc(date, time, zone)));

/** Two weeks of days, enough for five or six sign changes. */
const days = Array.from({ length: 14 }, (_, index) => `2026-11-${String(index + 1).padStart(2, "0")}`);

describe("find my rashi", () => {
  it("with a birth time, is the Moon's sign at that moment", () => {
    expect(findMoonRashi("1990-08-15", "06:30", IST)).toEqual({ rashi: moonAt("1990-08-15", "06:30") });
    expect(findMoonRashi("1990-08-15", "06:30", "Europe/London")).toEqual({ rashi: moonAt("1990-08-15", "06:30", "Europe/London") });
  });

  it("without a time, gives one rashi on a day the Moon stays in a sign", () => {
    const calm = days.filter((day) => moonAt(day, "00:00") === moonAt(day, "23:59"));
    expect(calm.length).toBeGreaterThan(5);
    for (const day of calm) expect(findMoonRashi(day, null, IST)).toEqual({ rashi: moonAt(day, "12:00") });
  });

  it("without a time, gives both rashis and the minute the Moon moved on, on a day it changes sign", () => {
    const changing = days.filter((day) => moonAt(day, "00:00") !== moonAt(day, "23:59"));
    expect(changing.length).toBeGreaterThanOrEqual(4);
    for (const day of changing) {
      const finding = findMoonRashi(day, null, IST);
      if (!("changeAt" in finding)) throw new Error(`${day}: expected two rashis`);
      expect(finding.second).toBe((finding.first + 1) % 12);
      const [hour = 0, minute = 0] = finding.changeAt.split(":").map(Number);
      const before = `${String(Math.floor((hour * 60 + minute - 1) / 60)).padStart(2, "0")}:${String((hour * 60 + minute - 1) % 60).padStart(2, "0")}`;
      expect(moonAt(day, before)).toBe(finding.first);
      expect(moonAt(day, finding.changeAt)).toBe(finding.second);
    }
  });
});
