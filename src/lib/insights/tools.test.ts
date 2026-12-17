import { describe, expect, it } from "vitest";
import type { ToolFunnel } from "@/types";
import { FREE_TOOLS } from "./journey";
import { rashiBoard, TOOL_ORDER, toolsTakeaway, toolStepRows } from "./tools";

const words = { names: { kundli: "Kundli", milan: "Kundli Milan", manglik: "Manglik", panchang: "Panchang", rashifal: "Rashifal" }, booked: "{tool} led to the most bookings: {count}.", results: "{tool} is opened most ({count}); {percent}% got a result." };
const funnel = (key: ToolFunnel["key"], opened: number, used: number, pdf: number, booked: number | null): ToolFunnel => ({ key, opened, used, pdf, booked });

describe("the Free tools card", () => {
  it("keeps the tools in the tracker's order", () => {
    expect(TOOL_ORDER).toEqual(FREE_TOOLS);
  });

  it("gives each step its share of those who opened the tool, and the period before's", () => {
    const rows = toolStepRows(funnel("kundli", 40, 30, 10, 2), funnel("kundli", 20, 10, 2, 1));
    expect(rows.map((row) => [row.step, row.value, row.share, row.beforeShare, row.phase])).toEqual([
      ["opened", 40, 100, null, 1],
      ["used", 30, 75, 50, 2],
      ["pdf", 10, 25, 10, 3],
      ["booked", 2, 5, 5, 4],
    ]);
    // Rashifal has no PDF; an older period doesn't know bookings.
    expect(toolStepRows(funnel("rashifal", 10, 6, 0, null)).map((row) => [row.step, row.value, row.beforeShare])).toEqual([
      ["opened", 10, null],
      ["used", 6, null],
      ["booked", null, null],
    ]);
    expect(toolStepRows(funnel("milan", 0, 0, 0, 0))[0]!.share).toBe(0);
  });

  it("lays out the twelve signs for a period, naming the one read most", () => {
    const rashis = [
      { key: "weekly|mesh", visitors: 6 },
      { key: "today|mesh", visitors: 2 },
      { key: "weekly|meen", visitors: 2 },
      { key: "weekly|pluto", visitors: 9 },
    ];
    const all = rashiBoard(rashis, "all");
    expect(all.signs).toHaveLength(12);
    expect(all.signs[0]).toEqual({ rashi: "mesh", visitors: 8 });
    expect(all).toMatchObject({ total: 10, most: 8, top: { rashi: "mesh", share: 80 } });
    expect(rashiBoard(rashis, "today")).toMatchObject({ total: 2, top: { rashi: "mesh", share: 100 } });
    expect(rashiBoard(rashis, "monthly")).toMatchObject({ total: 0, most: 0, top: null });
  });

  it("says which tool led to bookings, else which is opened most", () => {
    expect(toolsTakeaway({ tools: [funnel("kundli", 40, 30, 10, 2), funnel("milan", 10, 5, 1, 3)] }, words)).toBe("Kundli Milan led to the most bookings: 3.");
    expect(toolsTakeaway({ tools: [funnel("kundli", 40, 30, 10, 0), funnel("rashifal", 90, 80, 0, 0)] }, words)).toBe("Kundli is opened most (40); 75% got a result.");
    expect(toolsTakeaway({ tools: [funnel("kundli", 4, 3, 1, null)] }, words)).toBeNull();
  });
});
