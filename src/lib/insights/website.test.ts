import { describe, expect, it } from "vitest";
import type { OriginRow } from "@/types";
import { chartTheme } from "./chart-theme";
import { bookingRate, channelSlot, levelOf, mergePages, originNodes, seriesValues, tagName, visitorsOption, websiteTakeaway, type OriginNode } from "./website";

const row = (medium: string, source: string, campaign: string, content: string, visits: number | null, bookings = 0, paise: number | null = 0, chats = 0): OriginRow => ({
  medium,
  source,
  campaign,
  content,
  visits,
  chats,
  bookings,
  paise,
});

const ROWS: OriginRow[] = [
  row("social", "instagram", "diwali", "story", 30, 1, 100000, 2),
  row("social", "instagram", "diwali", "bio", 10, 2, 300000),
  row("social", "instagram", "", "", 20, 0),
  row("social", "facebook", "", "", 5, 0),
  row("search", "google", "", "", 60, 1, 150000, 1),
  row("", "direct", "", "", 25, 0),
];

describe("the drill-down", () => {
  it("shows the first level not chosen", () => {
    expect(levelOf({})).toBe("medium");
    expect(levelOf({ medium: "social" })).toBe("source");
    expect(levelOf({ medium: "social", source: "instagram", campaign: "diwali" })).toBe("content");
    expect(levelOf({ medium: "social", source: "instagram", campaign: "diwali", content: "bio" })).toBe("content");
  });

  it("adds up each channel, the most visits first, knowing which have more below", () => {
    const nodes = originNodes({ rows: ROWS, mediums: null }, {});
    expect(nodes.map((node) => [node.key, node.visits, node.bookings, node.paise, node.chats, node.deeper, node.only])).toEqual([
      ["social", 65, 3, 400000, 2, true, null],
      // One source under it: it doesn't open, and names that source.
      ["search", 60, 1, 150000, 1, false, "google"],
      // Direct has only "direct" under it: nothing to open or name.
      ["", 25, 0, 0, 0, false, null],
    ]);
  });

  it("goes down to a source's campaigns, and a campaign's content", () => {
    const sources = originNodes({ rows: ROWS, mediums: null }, { medium: "social" });
    expect(sources.map((node) => [node.key, node.visits, node.deeper])).toEqual([
      ["instagram", 60, true],
      ["facebook", 5, false],
    ]);
    const campaigns = originNodes({ rows: ROWS, mediums: null }, { medium: "social", source: "instagram" });
    expect(campaigns.map((node) => [node.key, node.visits, node.deeper])).toEqual([
      ["diwali", 40, true],
      ["", 20, false],
    ]);
    const content = originNodes({ rows: ROWS, mediums: null }, { medium: "social", source: "instagram", campaign: "diwali" });
    expect(content.map((node) => [node.key, node.visits, node.bookings])).toEqual([
      ["story", 30, 1],
      ["bio", 10, 2],
    ]);
  });

  it("keeps money hidden for the team", () => {
    const nodes = originNodes({ rows: [row("search", "google", "", "", 4, 1, null)], mediums: null }, {});
    expect(nodes[0]!.paise).toBeNull();
  });

  it("takes older periods' channel visits from the daily totals", () => {
    const rows = [row("search", "google", "", "", null, 2, 0), row("", "direct", "", "", null, 1, 0)];
    const nodes = originNodes({ rows, mediums: { search: 50, none: 30, social: 12 } }, {});
    expect(nodes.map((node) => [node.key, node.visits, node.bookings])).toEqual([
      ["search", 50, 2],
      ["", 30, 1],
      ["social", 12, 0],
    ]);
    // Below the channels, visits aren't known.
    expect(originNodes({ rows, mediums: { search: 50 } }, { medium: "search" })[0]!.visits).toBeNull();
  });

  it("gives each known channel a fixed colour, the rest the neutral", () => {
    expect(channelSlot("")).toBe(0);
    expect(channelSlot("social")).toBe(2);
    expect(channelSlot("search")).toBe(4);
    expect(channelSlot("print")).toBeNull();
    expect(channelSlot("whatsapp-status")).toBeNull();
  });

  it("works out bookings per 100 visits", () => {
    expect(bookingRate({ visits: 40, bookings: 3 })).toBe(7.5);
    expect(bookingRate({ visits: 0, bookings: 1 })).toBeNull();
    expect(bookingRate({ visits: null, bookings: 1 })).toBeNull();
  });
});

describe("the takeaway", () => {
  const name = (key: string) => (key === "" ? "Direct" : key);
  const node = (key: string, visits: number | null, bookings: number): OriginNode => ({ key, visits, chats: 0, bookings, paise: null, deeper: false, only: null });

  it("names an entry bringing a clearly bigger share of bookings than of visits", () => {
    expect(websiteTakeaway([node("search", 60, 1), node("social", 20, 4), node("", 20, 0)], name)).toEqual({
      key: "punches",
      values: { name: "social", bookings: 80, visits: 20 },
    });
  });

  it("else names where most visits came from", () => {
    expect(websiteTakeaway([node("search", 60, 1), node("social", 40, 1)], name)).toEqual({ key: "most", values: { name: "search", percent: 60 } });
  });

  it("says nothing with too few visits", () => {
    expect(websiteTakeaway([node("search", 12, 3), node("social", 7, 1)], name)).toBeNull();
  });

  it("uses bookings for older periods without visits", () => {
    expect(websiteTakeaway([node("instagram", null, 4), node("google", null, 1)], name)).toEqual({ key: "mostBookings", values: { name: "instagram", count: 4, total: 5 } });
    expect(websiteTakeaway([node("instagram", null, 1)], name)).toBeNull();
  });
});

describe("names, pages and the chart", () => {
  it("turns a tag word into a name", () => {
    expect(tagName("diwali-sale_2026")).toBe("Diwali sale 2026");
    expect(tagName("session-reminder")).toBe("Session reminder");
  });

  it("merges a page across languages, keeping Other last", () => {
    expect(mergePages({ "/en/": 10, "/hi/": 4, "/en/services/": 6, "/mr/kundli/": 1, other: 3 }, 2)).toEqual([
      { key: "/", views: 14 },
      { key: "/services/", views: 6 },
      { key: "other", views: 4 },
    ]);
  });

  it("puts each bucket's visitors in order, zero for empty ones", () => {
    expect(seriesValues([{ bucket: "2026-12-02", visitors: 5 }], ["2026-12-01", "2026-12-02"], "visitors")).toEqual([0, 5]);
    expect(seriesValues([{ bucket: "2026-12-01", bookings: 2 }], ["2026-12-01"], "bookings")).toEqual([2]);
  });

  it("draws this period over the period before's ghost line", () => {
    const option = visitorsOption(chartTheme("light"), ["1 Dec", "2 Dec"], [3, 5], [4, null], { now: "Visitors", before: "Before", count: String });
    const series = option.series as { name?: string; lineStyle?: { type?: unknown } }[];
    expect(series.map((item) => item.name)).toEqual(["Before", "Visitors"]);
    expect(series[0]!.lineStyle!.type).toEqual([2, 4]);
    const tooltip = (option.tooltip as { formatter: (params: unknown) => string }).formatter([{ dataIndex: 0 }]);
    expect(tooltip).toContain("1 Dec");
    expect(tooltip).toContain("Before");
    expect(visitorsOption(chartTheme("dark"), ["1 Dec"], [3], null, { now: "Visitors", before: "Before", count: String }).series).toHaveLength(1);
  });
});
