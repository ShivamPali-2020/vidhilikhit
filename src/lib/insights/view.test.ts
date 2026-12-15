import { describe, expect, it } from "vitest";
import { fillSeries, heatGrid, hourLabel, percentOf, rankCounts, trendOf, whatsappLink } from "./view";

describe("Insights view helpers", () => {
  it("fills every bucket, empty ones as zero, in order", () => {
    const rows = [{ bucket: "2026-12-03", made: 2, held: 1 }];
    expect(fillSeries(rows, ["2026-12-01", "2026-12-02", "2026-12-03"], ["made", "held"])).toEqual([
      { bucket: "2026-12-01", values: [0, 0] },
      { bucket: "2026-12-02", values: [0, 0] },
      { bucket: "2026-12-03", values: [2, 1] },
    ]);
  });

  it("ranks counts with the rest folded into other, last", () => {
    expect(rankCounts({ google: 4, other: 1, direct: 9, instagram: 4, x: 1 }, 2)).toEqual([
      { key: "direct", count: 9 },
      { key: "google", count: 4 },
      { key: "other", count: 6 },
    ]);
    expect(rankCounts(null)).toEqual([]);
    expect(rankCounts({ a: 0 })).toEqual([]);
  });

  it("says how a number moved", () => {
    expect(trendOf(12, 10)).toEqual({ tone: "up", percent: 20 });
    expect(trendOf(5, 10)).toEqual({ tone: "down", percent: 50 });
    expect(trendOf(3, 3)).toEqual({ tone: "same", percent: 0 });
    expect(trendOf(3, 0)).toEqual({ tone: "fresh", percent: 0 });
    expect(trendOf(0, 0)).toEqual({ tone: "none", percent: 0 });
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(1, 0)).toBe(0);
  });

  it("lays out busy hours from 8 am to 9 pm, stretched to early or late sessions", () => {
    const grid = heatGrid([
      { day: 1, hour: 10, count: 4 },
      { day: 7, hour: 6, count: 1 },
    ]);
    expect(grid.hours[0]).toBe(6);
    expect(grid.hours.at(-1)).toBe(21);
    expect(grid.rows).toHaveLength(7);
    expect(grid.rows[0]!.find((cell) => cell.hour === 10)!.level).toBe(4);
    expect(grid.rows[6]!.find((cell) => cell.hour === 6)!.level).toBe(1);
    expect(heatGrid([]).max).toBe(0);
    expect(hourLabel(0)).toBe("12 am");
    expect(hourLabel(13)).toBe("1 pm");
  });

  it("builds WhatsApp links, adding India's code to 10-digit numbers", () => {
    expect(whatsappLink("98765 43210", "Hi there")).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(whatsappLink("+44 7700 900123", "Hi")).toBe("https://wa.me/447700900123?text=Hi");
    expect(whatsappLink("123", "Hi")).toBeNull();
    expect(whatsappLink(null, "Hi")).toBeNull();
  });
});
