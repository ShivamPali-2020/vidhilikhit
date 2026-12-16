import { describe, expect, it } from "vitest";
import type { ConsultationRow, RevenueDay } from "@/types";
import { chartTheme, heatColor } from "./chart-theme";
import { busiestSlot, consultationsTakeaway, consultationViews, yearOption } from "./consultations";
import { bucketOfDay, bucketParts, dailyOption, netOf, raceStatus, revenueTakeaway, runningNet, waterfallSteps } from "./revenue";

const day = (date: string, online = 0, direct = 0, plans = 0, refunds = 0): RevenueDay => ({ day: date, online, direct, plans, refunds });
const rupees = (paise: number) => `₹${paise / 100}`;

describe("the race", () => {
  it("runs a total day by day, days without money adding nothing", () => {
    expect(netOf(day("2026-12-01", 100, 50, 20, 30))).toBe(140);
    expect(runningNet([day("2026-12-01", 100), day("2026-12-03", 50, 0, 0, 20)], ["2026-12-01", "2026-12-02", "2026-12-03"])).toEqual([100, 100, 130]);
  });

  it("says how far ahead or behind the period before it is on the same day", () => {
    expect(raceStatus([100, 300], [50, 120, 400])).toEqual({ key: "ahead", gap: 180 });
    expect(raceStatus([100], [250, 300])).toEqual({ key: "behind", gap: 150 });
    expect(raceStatus([100, 200], [200])).toEqual({ key: "level", gap: 0 });
    expect(raceStatus([0, 0], [0, 0])).toBeNull();
    expect(raceStatus([100], null)).toBeNull();
    expect(revenueTakeaway({ key: "ahead", gap: 420000 }, rupees)).toEqual({ key: "ahead", values: { money: "₹4200" } });
    expect(revenueTakeaway(null, rupees)).toBeNull();
  });
});

describe("each day", () => {
  it("puts days into their day, week or month", () => {
    expect(bucketOfDay("2026-12-17", "day")).toBe("2026-12-17");
    // 17 Dec 2026 is a Thursday; its week starts on Monday the 14th.
    expect(bucketOfDay("2026-12-17", "week")).toBe("2026-12-14");
    expect(bucketOfDay("2026-12-14", "week")).toBe("2026-12-14");
    expect(bucketOfDay("2026-12-20", "week")).toBe("2026-12-14");
    expect(bucketOfDay("2026-12-17", "month")).toBe("2026-12-01");
  });

  it("adds days up into buckets, zero where none", () => {
    const rows = bucketParts([day("2026-12-02", 100), day("2026-12-03", 50, 10, 0, 5), day("2027-01-04", 70)], ["2026-12-01", "2027-01-01"], "month");
    expect(rows).toEqual([day("2026-12-01", 150, 10, 0, 5), day("2027-01-01", 70)]);
  });

  it("stacks the parts with refunds below zero, over the period before's ghost", () => {
    const words = { online: "Online", direct: "Direct", plans: "Plans", refunds: "Refunds", before: "Before", money: rupees };
    const option = dailyOption(chartTheme("light"), ["1 Dec"], [day("2026-12-01", 100, 0, 0, 30)], [80], words);
    const series = option.series as { name: string; stack?: string; data: (number | null)[] }[];
    expect(series.map((item) => item.name)).toEqual(["Online", "Direct", "Plans", "Refunds", "Before"]);
    expect(series[3]!.data).toEqual([-30]);
    expect(series[3]!.stack).toBe("in");
    const tooltip = (option.tooltip as { formatter: (raw: unknown) => string }).formatter([{ dataIndex: 0 }]);
    expect(tooltip).toContain("Refunds");
    expect(tooltip).toContain("₹-0.3");
    expect(tooltip).not.toContain("Direct");
  });
});

describe("the waterfall", () => {
  it("steps down from full price to net, leaving out what took nothing", () => {
    const steps = waterfallSteps({ full: 1000, offers: 100, gateways: 0, refunds: 200, net: 700 })!;
    expect(steps.map((step) => [step.key, step.value, step.start, step.width])).toEqual([
      ["full", 1000, 0, 100],
      ["offers", -100, 90, 10],
      ["refunds", -200, 70, 20],
      ["net", 700, 0, 70],
    ]);
    expect(waterfallSteps({ full: 0, offers: 0, gateways: 0, refunds: 0, net: 0 })).toBeNull();
  });
});

describe("consultations", () => {
  const row = (slug: string, bookings: number, free: number, paise: number | null): ConsultationRow => ({
    slug,
    combo: false,
    bookings,
    free,
    credit: 0,
    paise,
    creditPaise: paise === null ? null : 0,
    sessions: 0,
    sessionsPaise: null,
  });
  const name = (slug: string) => slug.toUpperCase();

  it("averages over the bookings that weren't free, the most booked first", () => {
    const views = consultationViews([row("kundli", 2, 0, 300000), row("career", 5, 1, 400000), row("free-chat", 1, 1, 0)]);
    expect(views.map((view) => [view.slug, view.paid, view.average])).toEqual([
      ["career", 4, 100000],
      ["kundli", 2, 150000],
      ["free-chat", 0, null],
    ]);
    expect(consultationViews([row("career", 3, 0, null)])[0]!.average).toBeNull();
  });

  it("names the best earner per booking for owners, else the most booked", () => {
    const owner = consultationViews([row("kundli", 2, 0, 300000), row("career", 5, 1, 400000)]);
    expect(consultationsTakeaway(owner, name, rupees)).toEqual({ key: "earnsMost", values: { name: "KUNDLI", money: "₹1500" } });
    const team = consultationViews([row("kundli", 2, 0, null), row("career", 5, 1, null)]);
    expect(consultationsTakeaway(team, name, rupees)).toEqual({ key: "mostBooked", values: { name: "CAREER", count: 5, total: 7 } });
    expect(consultationsTakeaway(consultationViews([row("career", 3, 0, null)]), name, rupees)).toBeNull();
  });

  it("finds the busiest slot", () => {
    expect(busiestSlot([{ day: 6, hour: 11, count: 3 }, { day: 2, hour: 18, count: 3 }, { day: 1, hour: 9, count: 1 }])).toEqual({ day: 2, hour: 18, count: 3 });
    expect(busiestSlot([])).toBeNull();
  });

  it("shades Year at a glance by bookings or money", () => {
    const theme = chartTheme("light");
    const year = [
      { day: "2026-12-01", bookings: 2, paise: 300000 },
      { day: "2026-12-02", bookings: 1, paise: -50000 },
    ];
    const words = { title: (date: string) => date, bookings: (n: number) => `${n} bookings`, money: rupees, days: ["S", "M", "T", "W", "T", "F", "S"], months: ["Jan"] };
    const option = yearOption(theme, year, { from: "2025-12-17", to: "2026-12-16" }, "money", words);
    const data = (option.series as { data: { value: [string, number]; itemStyle: { color: string } }[] }[])[0]!.data;
    expect(data.map((item) => item.value)).toEqual([
      ["2026-12-01", 300000],
      ["2026-12-02", 0],
    ]);
    expect(data[1]!.itemStyle.color).toBe(theme.subtle);
    const tooltip = (option.tooltip as { formatter: (raw: unknown) => string }).formatter({ value: ["2026-12-01", 300000] });
    expect(tooltip).toContain("2 bookings");
    expect(tooltip).toContain("₹3000");
  });

  it("draws in ECharts without complaint, each day keeping its own shade", async () => {
    // ECharts throws "Heatmap must use with visualMap" outside production builds when the hidden visual map is missing.
    const { init } = await import("@/components/dashboard/insights/kit/echarts-setup");
    const theme = chartTheme("light");
    const words = { title: (date: string) => date, bookings: (n: number) => `${n} bookings`, money: rupees, days: ["S", "M", "T", "W", "T", "F", "S"], months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] };
    const option = yearOption(theme, [{ day: "2026-12-01", bookings: 4, paise: 300000 }], { from: "2025-12-17", to: "2026-12-16" }, "bookings", words);
    const chart = init(null, undefined, { renderer: "svg", ssr: true, width: 800, height: 160 });
    expect(() => chart.setOption(option)).not.toThrow();
    const svg = chart.renderToSVGString().toLowerCase();
    chart.dispose();
    expect(svg).toContain(heatColor(theme, 4, 4).toLowerCase());
  });
});
