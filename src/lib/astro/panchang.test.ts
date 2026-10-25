import { describe, expect, it } from "vitest";
import { at } from "@/lib/utils/at";
import fixtures from "./__fixtures__/reference-charts.json";
import { NAKSHATRA_SPAN, norm360 } from "./angles";
import { calculatePanchang } from "./panchang";
import { calculateKundli } from "./kundli";

const place = (row: { place: string; lat: number; lon: number }) => ({
  name: row.place,
  latitude: row.lat,
  longitude: row.lon,
  timeZone: "Asia/Kolkata",
});

describe("panchang matches Swiss Ephemeris at sunrise", () => {
  it.each(fixtures.panchang.map((row) => [`${row.place} ${row.date}`, row] as const))("%s", (_, row) => {
    const panchang = calculatePanchang(row.date, place(row));
    for (const key of ["sunrise", "sunset"] as const) {
      const seconds = Math.abs(new Date(panchang[key]).getTime() - new Date(row[key]).getTime()) / 1000;
      expect(seconds, key).toBeLessThan(60);
    }
    expect(at(panchang.tithis, 0).index).toBe(Math.floor(norm360(row.moonAtSunrise - row.sunAtSunrise) / 12));
    expect(at(panchang.nakshatras, 0).index).toBe(Math.floor(row.moonAtSunrise / NAKSHATRA_SPAN));
    expect(at(panchang.yogas, 0).index).toBe(
      Math.floor(norm360(row.sunAtSunrise + row.moonAtSunrise) / NAKSHATRA_SPAN),
    );
  });
});

describe("panchang details", () => {
  const pusad = { name: "Pusad", latitude: 19.9133, longitude: 77.5725, timeZone: "Asia/Kolkata" };

  it("lists limbs in order, each ending before the next sunrise or running past it", () => {
    const panchang = calculatePanchang("2026-10-25", pusad);
    for (const spans of [panchang.tithis, panchang.nakshatras, panchang.yogas, panchang.karanas]) {
      expect(spans.length).toBeGreaterThan(0);
      spans.slice(0, -1).forEach((span) => expect(span.end).not.toBeNull());
      expect(spans.at(-1)!.end === null || spans.at(-1)!.end! < panchang.nextSunrise).toBe(true);
    }
    expect(panchang.vara).toBe(0);
    expect(panchang.sunrise < panchang.rahuKaal.start && panchang.rahuKaal.end <= panchang.sunset).toBe(true);
  });

  it("names lunar months and years (Diwali 2026 falls in Amanta Ashvin, Shaka 1948)", () => {
    // Lakshmi Puja, 8 November 2026: Ashvin Amavasya in the Amanta calendar.
    const diwali = calculatePanchang("2026-11-08", pusad);
    expect(diwali.month).toBe(6);
    expect(diwali.shakaYear).toBe(1948);
    expect(diwali.vikramYear).toBe(2083);
  });

  it("finds the 2026 Adhika Jyeshtha", () => {
    const adhik = calculatePanchang("2026-06-01", pusad);
    expect(adhik.adhika).toBe(true);
    expect(adhik.month).toBe(2);
  });
});

describe("kundli", () => {
  it("builds a complete chart", () => {
    const kundli = calculateKundli({
      name: "Test",
      date: "1990-05-12",
      time: "14:30",
      place: { name: "Pusad", latitude: 19.9133, longitude: 77.5725, timeZone: "Asia/Kolkata" },
    });
    expect(kundli.utc).toBe("1990-05-12T09:00:00.000Z");
    expect(kundli.utcOffsetMinutes).toBe(330);
    expect(kundli.planets).toHaveLength(9);
    expect(kundli.planets.find((planet) => planet.id === "rahu")!.retrograde).toBe(true);
    expect(kundli.dasha).toHaveLength(9);
    for (const planet of kundli.planets) expect(planet.house).toBe(((planet.rashi - kundli.lagna.rashi + 12) % 12) + 1);
  });
});
