import { describe, expect, it } from "vitest";
import type { ToolFunnel } from "@/types";
import { FREE_TOOLS } from "./journey";
import { cardLine, rashiBoard, TOOL_ORDER, toolsTakeaway, toolStepRows } from "./tools";

const words = { names: { kundli: "Kundli", milan: "Kundli Milan", manglik: "Manglik", panchang: "Panchang", rashifal: "Rashifal" }, booked: "{tool} led to the most bookings: {count}.", results: "{tool} is opened most ({count}); {percent}% got a result." };
const funnel = (key: ToolFunnel["key"], opened: number, used: number, pdf: number, booked: number | null, asked = 0): ToolFunnel => ({ key, opened, used, pdf, asked, booked });

describe("the Free tools card", () => {
  it("keeps the tools in the tracker's order", () => {
    expect(TOOL_ORDER).toEqual(FREE_TOOLS);
  });

  it("gives each step its share of those who opened the tool, and the period before's", () => {
    const rows = toolStepRows(funnel("kundli", 40, 30, 10, 2, 4), funnel("kundli", 20, 10, 2, 1, 1));
    expect(rows.map((row) => [row.step, row.value, row.share, row.beforeShare, row.phase])).toEqual([
      ["opened", 40, 100, null, 1],
      ["used", 30, 75, 50, 2],
      ["pdf", 10, 25, 10, 3],
      ["asked", 4, 10, 5, 3],
      ["booked", 2, 5, 5, 4],
    ]);
    // Rashifal has no PDF (its nudge counts as asked); an older period doesn't know bookings.
    expect(toolStepRows(funnel("rashifal", 10, 6, 0, null, 1)).map((row) => [row.step, row.value, row.beforeShare])).toEqual([
      ["opened", 10, null],
      ["used", 6, null],
      ["asked", 1, null],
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

describe("the nudge card's line", () => {
  it("gives each part as a share of those who saw it", () => {
    expect(cardLine({ seen: 40, asked: 6, book: 3, booked: 2 })).toEqual({
      seen: 40,
      asked: { value: 6, percent: 15 },
      book: { value: 3, percent: 8 },
      booked: { value: 2, percent: 5 },
    });
  });

  it("leaves out booked for older periods, and says nothing when nobody saw it", () => {
    expect(cardLine({ seen: 10, asked: 1, book: 0, booked: null })?.booked).toBeNull();
    expect(cardLine({ seen: 0, asked: 0, book: 0, booked: 0 })).toBeNull();
    expect(cardLine(undefined)).toBeNull();
  });
});
