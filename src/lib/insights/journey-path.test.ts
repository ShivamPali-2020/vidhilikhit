import { describe, expect, it } from "vitest";
import type { JourneyInsights } from "@/types";
import { chartTheme } from "./chart-theme";
import { flowOption, outcomeColor } from "./flow-option";
import { JOURNEY_STEPS } from "./journey";
import { flowGraph, journeyTakeaway, outcomeOf, PATH_STEPS, pathRows } from "./journey-path";

const path = (...visits: number[]): JourneyInsights["path"] => PATH_STEPS.map(({ step }, at) => ({ step, visits: visits[at] ?? 0 }));

describe("the Journey's path", () => {
  it("counts each step as reaching it or going further, with the same bits as SQL journey_path()", () => {
    expect(PATH_STEPS.map((row) => [row.step, row.mask])).toEqual([
      ["visits", 0],
      ["looked", 66047],
      ["consultation", 66046],
      ["book", 66044],
      ["time", 66040],
      ["details", 66032],
      ["pay", 65984],
      ["booked", 65664],
    ]);
    // Every later step's bits are inside the one before, so the path only narrows.
    PATH_STEPS.slice(2).forEach((row, at) => expect(row.mask & PATH_STEPS[at + 1]!.mask).toBe(row.mask));
    expect(PATH_STEPS.at(-1)!.mask).toBe(JOURNEY_STEPS.paid | JOURNEY_STEPS.booked);
  });

  it("reads how far a visit got for the Flow", () => {
    expect(outcomeOf(0)).toBe("looked");
    expect(outcomeOf(JOURNEY_STEPS.consultations)).toBe("looked");
    expect(outcomeOf(JOURNEY_STEPS.time)).toBe("book");
    expect(outcomeOf(JOURNEY_STEPS.book | JOURNEY_STEPS.whatsapp)).toBe("chat");
    expect(outcomeOf(JOURNEY_STEPS.whatsapp | JOURNEY_STEPS.booked)).toBe("booked");
  });

  it("works out shares, who went no further and the biggest drop", () => {
    const rows = pathRows(path(200, 120, 90, 60, 20, 15, 12, 10), path(100, 50, 40, 30, 10, 8, 6, 5));
    expect(rows[0]).toMatchObject({ step: "visits", share: 100, left: 0, kept: null, before: 100, beforeShare: 100 });
    expect(rows[3]).toMatchObject({ step: "book", visits: 60, share: 30, left: 30, kept: 66.7 });
    // 60 → 20 at "time" loses two thirds: the biggest share lost.
    expect(rows.filter((row) => row.biggestDrop).map((row) => row.step)).toEqual(["time"]);
    expect(rows[7]).toMatchObject({ step: "booked", phase: 4, before: 5, beforeShare: 5 });
  });

  it("doesn't call a tiny step's drop the biggest, and keeps the daily totals from rising", () => {
    const rows = pathRows(path(30, 10, 4, 4, 1, 1, 0, 0), null);
    // 10 → 4 (60%) counts; 4 → 1 (75%) is under 5 visits, so it doesn't.
    expect(rows.find((row) => row.biggestDrop)?.step).toBe("consultation");
    expect(rows[0]!.before).toBeNull();
    const daily = pathRows(path(50, 60, 20, 25, 0, 0, 0, 0), null);
    expect(daily.map((row) => row.visits).slice(0, 4)).toEqual([50, 50, 20, 20]);
    expect(daily[1]!.left).toBe(0);
  });

  it("says one thing about the path, and nothing with too few visits", () => {
    const name = (step: string) => step.toUpperCase();
    expect(journeyTakeaway(pathRows(path(200, 120, 90, 60, 20, 15, 12, 10), null), name)).toEqual({ key: "dropAt", values: { step: "TIME", from: "BOOK", percent: 67 } });
    expect(journeyTakeaway(pathRows(path(12, 5, 3, 1, 0, 0, 0, 0), null), name)).toBeNull();
    expect(journeyTakeaway(pathRows(path(40, 0, 0, 0, 0, 0, 0, 0), null), name)).toEqual({ key: "noBookings", values: { count: "40" } });
  });
});

describe("the Journey's Flow", () => {
  const flow = [
    { source: "other", outcome: "looked" as const, visits: 50 },
    { source: "google", outcome: "looked" as const, visits: 40 },
    { source: "google", outcome: "booked" as const, visits: 4 },
    { source: "instagram", outcome: "book" as const, visits: 70 },
    { source: "instagram", outcome: "chat" as const, visits: 0 },
  ];

  it("puts sources by visits (Other last) and outcomes from least to furthest", () => {
    const graph = flowGraph(flow);
    expect(graph.nodes.map((node) => `${node.id}=${node.visits}`)).toEqual(["s:instagram=70", "s:google=44", "s:other=50", "o:looked=90", "o:book=70", "o:booked=4"]);
    expect(graph.links).toHaveLength(4);
    expect(graph.links[0]).toEqual({ source: "s:other", target: "o:looked", value: 50, from: "other", outcome: "looked" });
  });

  it("colours outcomes on the phase ramp and sources quietly, with labels and counts", () => {
    const theme = chartTheme("light");
    const option = flowOption(theme, flowGraph(flow), { source: (key) => key, outcome: (key) => key.toUpperCase(), visits: "visits", count: (value) => String(value) });
    const series = (option.series as { data: { name: string; itemStyle: { color: string }; label: { formatter: string; position: string } }[]; links: { lineStyle: { color: string } }[] }[])[0]!;
    const booked = series.data.find((node) => node.name === "o:booked")!;
    expect(booked.itemStyle.color).toBe(theme.phases[3]);
    expect(booked.label).toEqual({ position: "left", formatter: "BOOKED · 4" });
    expect(series.data[0]!.label.position).toBe("right");
    expect(outcomeColor(theme, "looked")).toBe(theme.phases[0]);
    expect(series.links[0]!.lineStyle.color).toMatch(/^rgba\(/);
    const tooltip = (option.tooltip as { formatter: (params: unknown) => string }).formatter;
    expect(tooltip({ dataType: "edge", data: { source: "s:google", target: "o:booked", value: 4 } })).toContain("google → BOOKED");
    expect(tooltip({ dataType: "node", name: "s:<b>" })).not.toContain("<b>");
  });
});
