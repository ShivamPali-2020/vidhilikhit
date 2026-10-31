import { describe, expect, it } from "vitest";
import fixtures from "./__fixtures__/reference-charts.json";
import { norm180 } from "./angles";
import { grahaMotion, meanAyanamsa, siderealAscendant, siderealLongitude } from "./positions";

/**
 * Reference charts: 50 random moments (1930–2035) at 18 places, from Indian
 * towns to Oslo and Sydney, calculated once with Swiss Ephemeris (Lahiri).
 * Tolerances in arcseconds; an arcminute is far below anything a chart shows.
 */
const ARCSEC = 1 / 3600;
const TOLERANCE = { planet: 30, ascendant: 10, ayanamsa: 1, meanNode: 2, trueNode: 60 };

type Chart = (typeof fixtures.charts)[number];
const VISIBLE = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;

describe("sidereal positions match Swiss Ephemeris", () => {
  it.each(fixtures.charts.map((chart) => [chart.id, chart] as const))("%s", (_, chart: Chart) => {
    const at = new Date(chart.utc);
    expect(Math.abs(meanAyanamsa(at) - chart.ayanamsa) / ARCSEC).toBeLessThan(TOLERANCE.ayanamsa);
    for (const id of VISIBLE) {
      const { longitude, speed } = grahaMotion(id, at);
      expect(Math.abs(norm180(longitude - chart[id])) / ARCSEC, id).toBeLessThan(TOLERANCE.planet);
      // Same direction of motion (retrograde or not), except right at a station.
      const reference = chart[`${id}Speed`];
      if (Math.abs(reference) > 0.01) expect(Math.sign(speed), `${id} speed`).toBe(Math.sign(reference));
    }
    expect(Math.abs(norm180(siderealLongitude("rahu", at, "mean") - chart.meanNode)) / ARCSEC).toBeLessThan(
      TOLERANCE.meanNode,
    );
    expect(Math.abs(norm180(siderealLongitude("rahu", at, "true") - chart.trueNode)) / ARCSEC).toBeLessThan(
      TOLERANCE.trueNode,
    );
    expect(Math.abs(norm180(siderealAscendant(at, chart.lat, chart.lon) - chart.ascendant)) / ARCSEC).toBeLessThan(
      TOLERANCE.ascendant,
    );
  });

  it("keeps Ketu exactly opposite Rahu", () => {
    const at = new Date("2026-10-25T06:30:00Z");
    for (const node of ["mean", "true"] as const) {
      expect(norm180(siderealLongitude("ketu", at, node) - siderealLongitude("rahu", at, node) - 180)).toBeCloseTo(
        0,
        9,
      );
    }
  });
});
