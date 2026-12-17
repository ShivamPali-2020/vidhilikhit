import { describe, expect, it } from "vitest";
import type { ClientsInsights } from "@/types";
import { chartTheme } from "./chart-theme";
import { clientsOption, clientsTakeaway, cohortRows, cohortShade, STAGES } from "./clients";

const stages = (drifting = 0) => ({ now: { new: 0, returning: 0, drifting, lapsed: 0 }, before: { new: 0, returning: 0, drifting: 0, lapsed: 0 } });
const month = (name: string) => `“${name}”`;

describe("the come-back grid", () => {
  it("turns counts into shares, leaving months not yet passed empty", () => {
    expect(cohortRows([{ month: "2026-06-01", clients: 8, back: [1, 2, 3, null, null] }])).toEqual([
      {
        month: "2026-06-01",
        clients: 8,
        cells: [
          { months: 1, back: 1, percent: 13 },
          { months: 2, back: 2, percent: 25 },
          { months: 3, back: 3, percent: 38 },
          { months: 6, back: null, percent: null },
          { months: 12, back: null, percent: null },
        ],
      },
    ]);
    expect(cohortRows([{ month: "2026-07-01", clients: 0, back: [0, 0, 0, null, null] }])[0]!.cells[0]!.percent).toBeNull();
  });

  it("shades cells by their share, with text that reads on them", () => {
    const light = chartTheme("light");
    expect(cohortShade(light, 100).ink).toBe("light");
    expect(cohortShade(light, 0).ink).toBe("dark");
    expect(cohortShade(chartTheme("dark"), 100).ink).toBe("dark");
    expect(cohortShade(light, 50).background).not.toBe(cohortShade(light, 90).background);
  });
});

describe("the takeaway", () => {
  it("names the month whose new clients came back most within 3 months, with enough of them", () => {
    const cohorts: ClientsInsights["cohorts"] = [
      { month: "2026-10-01", clients: 2, back: [2, 2, 2, null, null] }, // too few to name
      { month: "2026-08-01", clients: 10, back: [1, 3, 4, 5, null] },
      { month: "2026-07-01", clients: 5, back: [1, 1, 1, 2, null] },
    ];
    expect(clientsTakeaway({ cohorts, stages: stages(4) }, month)).toEqual({ key: "cohort", values: { month: "“2026-08-01”", percent: 40 } });
  });

  it("falls back to how many are drifting, else says nothing", () => {
    const cohorts: ClientsInsights["cohorts"] = [{ month: "2026-11-01", clients: 6, back: [0, null, null, null, null] }];
    expect(clientsTakeaway({ cohorts, stages: stages(3) }, month)).toEqual({ key: "drifting", values: { count: "3" } });
    expect(clientsTakeaway({ cohorts, stages: stages(0) }, month)).toBeNull();
  });
});

describe("the stages and the chart", () => {
  it("keeps the stages in order with their fixed colours", () => {
    expect(STAGES.map((stage) => [stage.key, stage.slot])).toEqual([
      ["new", 1],
      ["returning", 0],
      ["drifting", 5],
      ["lapsed", null],
    ]);
  });

  it("stacks new over returning in their stage colours, over the dotted period before", () => {
    const theme = chartTheme("light");
    const option = clientsOption(theme, ["1 Dec", "2 Dec"], [{ new: 1, returning: 2 }, { new: 0, returning: 1 }], [2, null], {
      new: "New",
      returning: "Returning",
      before: "Before",
      format: String,
    });
    const series = option.series as { type: string; data: unknown[]; stack?: string; itemStyle?: { color: string } }[];
    expect(series.map((item) => item.type)).toEqual(["bar", "bar", "line"]);
    expect(series[0]!.data).toEqual([1, 0]);
    expect(series[0]!.itemStyle?.color).toBe(theme.series[1]);
    expect(series[1]!.itemStyle?.color).toBe(theme.series[0]);
    expect(series[2]!.data).toEqual([2, null]);
  });
});
