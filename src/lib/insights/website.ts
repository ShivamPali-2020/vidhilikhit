import type { CountMap, Origin, OriginLevel, OriginRow, SourcesInsights } from "@/types";
import { categoryAxis, ghostLine, lineStyle, tooltipHtml, valueAxis, type ChartOption, type TooltipRow } from "./chart-options";
import { compactCount, type ChartTheme } from "./chart-theme";
import type { Sentence } from "./pulse";
import { percentOf } from "./view";

/**
 * Insights → Website (docs/dashboard/SKILL.md → Insights → Website): the
 * drill-down from channel to source to campaign to content, each level's
 * visits, chats, bookings and money added up from `insights_sources()`'s
 * rows, the channels' fixed colours, the takeaway sentence, the pages and
 * the visitors chart. Pure, so it's tested.
 */

/** The drill-down's levels, in order. */
export const ORIGIN_LEVELS: readonly OriginLevel[] = ["medium", "source", "campaign", "content"];

/**
 * Each known channel's place in the series colours (`themeConfig.chart`),
 * fixed so a channel keeps its colour whatever the period ('' is direct).
 * Other channels (print, custom `utm_medium` words, not known) share the
 * quiet neutral.
 */
const CHANNEL_SLOTS: Readonly<Record<string, number>> = { "": 0, email: 1, social: 2, referral: 3, search: 4, paid: 5, ai: 6, listing: 7 };

/** A channel's series colour (0–7), or null for the quiet neutral. */
export const channelSlot = (medium: string): number | null => CHANNEL_SLOTS[medium] ?? null;

/** One entry of a level: a channel, source, campaign or content, with everything under it added up. */
export type OriginNode = {
  key: string;
  /** Null when the period is older than the visits kept (below the channels). */
  visits: number | null;
  chats: number;
  bookings: number;
  paise: number | null;
  /** It has more than one thing below it, or a campaign or content tag further down: it opens. */
  deeper: boolean;
  /** When it doesn't open: the one thing just below it, if it's worth saying (a channel's only source). */
  only: string | null;
};

/** Where the drill-down is: the keys chosen so far, from the channel down. */
export type OriginPath = Partial<Origin>;

/** The level shown for a path: the first one not chosen (the last level once all others are). */
export const levelOf = (path: OriginPath): OriginLevel => ORIGIN_LEVELS.find((level) => path[level] === undefined) ?? "content";

const matches = (row: Origin, path: OriginPath) => ORIGIN_LEVELS.every((level) => path[level] === undefined || row[level] === path[level]);

const addNullable = (sum: number | null, value: number | null) => (value === null ? sum : (sum ?? 0) + value);

/**
 * The entries of the level under `path`, the most visits first (then the
 * most bookings). For older periods the channels' visits come from the
 * daily totals (`mediums`, "none" being direct), and channels with visits
 * but no bookings are added.
 */
export const originNodes = (data: Pick<SourcesInsights, "rows" | "mediums">, path: OriginPath): OriginNode[] => {
  const level = levelOf(path);
  const below = ORIGIN_LEVELS.slice(ORIGIN_LEVELS.indexOf(level) + 1);
  const nodes = new Map<string, OriginNode>();
  const under = new Map<string, Map<string, OriginRow>>();
  const blank = (key: string): OriginNode => ({ key, visits: null, chats: 0, bookings: 0, paise: null, deeper: false, only: null });
  for (const row of data.rows as readonly OriginRow[]) {
    if (!matches(row, path)) continue;
    const key = row[level];
    const node = nodes.get(key) ?? blank(key);
    node.visits = addNullable(node.visits, row.visits);
    node.chats += row.chats;
    node.bookings += row.bookings;
    node.paise = addNullable(node.paise, row.paise);
    nodes.set(key, node);
    const tuples = under.get(key) ?? new Map<string, OriginRow>();
    tuples.set(below.map((next) => row[next]).join("\u0000"), row);
    under.set(key, tuples);
  }
  for (const [key, tuples] of under) {
    const node = nodes.get(key)!;
    const [first] = tuples.values();
    const [next, ...further] = below;
    if (!first || !next) continue;
    node.deeper = tuples.size > 1 || further.some((later) => first[later] !== "");
    const value = first[next];
    node.only = !node.deeper && value !== "" && !(next === "source" && key === "" && value === "direct") ? value : null;
  }
  if (level === "medium" && data.mediums) {
    for (const node of nodes.values()) node.visits = 0;
    for (const [raw, visits] of Object.entries(data.mediums as CountMap)) {
      const key = raw === "none" ? "" : raw;
      const node = nodes.get(key) ?? blank(key);
      node.visits = (node.visits ?? 0) + visits;
      nodes.set(key, node);
    }
  }
  return [...nodes.values()].sort((a, b) => (b.visits ?? -1) - (a.visits ?? -1) || b.bookings - a.bookings || a.key.localeCompare(b.key));
};

/** A level's totals, for the shares. Visits are null when no entry knows them. */
export const nodeTotals = (nodes: readonly OriginNode[]) => ({
  visits: nodes.reduce<number | null>((sum, node) => addNullable(sum, node.visits), null),
  bookings: nodes.reduce((sum, node) => sum + node.bookings, 0),
});

/** Bookings per 100 visits (one decimal), or null with no visits. */
export const bookingRate = (node: Pick<OriginNode, "visits" | "bookings">): number | null =>
  node.visits && node.visits > 0 ? Math.round((node.bookings / node.visits) * 1000) / 10 : null;

/** The fewest visits (and bookings) the level needs before a takeaway is said. */
export const TAKEAWAY_VISITS = 20;
export const TAKEAWAY_BOOKINGS = 3;

/**
 * One line under the drill-down, from what the level shows:
 * - an entry that brought a clearly bigger share of bookings than of visits
 *   (at least 2 bookings, 15 points more): "Instagram brought 60% of bookings from 20% of visits.";
 * - else the entry with the most visits: "Most visits came from Google (42%).";
 * - for older periods without visits below the channels, the entry with the most bookings.
 * Nothing when there's too little to go on.
 */
export const websiteTakeaway = (nodes: readonly OriginNode[], name: (key: string) => string): Sentence | null => {
  const totals = nodeTotals(nodes);
  if (totals.visits === null || nodes.some((node) => node.visits === null)) {
    if (totals.bookings < TAKEAWAY_BOOKINGS) return null;
    const top = [...nodes].sort((a, b) => b.bookings - a.bookings)[0]!;
    return { key: "mostBookings", values: { name: name(top.key), count: top.bookings, total: totals.bookings } };
  }
  if (totals.visits < TAKEAWAY_VISITS) return null;
  if (totals.bookings >= TAKEAWAY_BOOKINGS) {
    const lifts = nodes
      .filter((node) => node.bookings >= 2)
      .map((node) => ({ node, bookings: percentOf(node.bookings, totals.bookings), visits: percentOf(node.visits ?? 0, totals.visits ?? 0) }))
      .sort((a, b) => b.bookings - b.visits - (a.bookings - a.visits));
    const best = lifts[0];
    if (best && best.bookings - best.visits >= 15) return { key: "punches", values: { name: name(best.node.key), bookings: best.bookings, visits: best.visits } };
  }
  const top = nodes[0];
  if (!top || !top.visits) return null;
  return { key: "most", values: { name: name(top.key), percent: percentOf(top.visits, totals.visits) } };
};

/** A tag word as a name: "diwali-sale_2026" → "Diwali sale 2026". */
export const tagName = (word: string): string => {
  const spaced = word.replace(/[-_.]+/g, " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : word;
};

/** Pages without their language, merged ("/en/services/" and "/hi/services/" → "/services/"), the most views first. "other" stays last. */
export const mergePages = (pages: CountMap, limit = 8): { key: string; views: number }[] => {
  const merged = new Map<string, number>();
  let other = 0;
  for (const [path, views] of Object.entries(pages)) {
    if (path === "other") {
      other += views;
      continue;
    }
    const key = path.replace(/^\/(en|hi|mr)(?=\/)/, "");
    merged.set(key, (merged.get(key) ?? 0) + views);
  }
  const ranked = [...merged.entries()].map(([key, views]) => ({ key, views })).sort((a, b) => b.views - a.views || a.key.localeCompare(b.key));
  const kept = ranked.slice(0, limit);
  other += ranked.slice(limit).reduce((sum, page) => sum + page.views, 0);
  return other > 0 ? [...kept, { key: "other", views: other }] : kept;
};

/** Each bucket's visitors in order (0 where a bucket has none), for this period's buckets or the period before's. */
export const seriesValues = (series: readonly { bucket: string; visitors: number }[], buckets: readonly string[]): number[] => {
  const by = new Map(series.map((point) => [point.bucket, point.visitors]));
  return buckets.map((bucket) => by.get(bucket) ?? 0);
};

type VisitorsWords = { now: string; before: string; count: (value: number) => string };

/**
 * Visitors over time: this period's line (the first series colour, a faint
 * wash under it) over the period before's dotted ghost, matched bucket by
 * bucket; one tooltip for both.
 */
export const visitorsOption = (theme: ChartTheme, labels: readonly string[], now: readonly number[], before: readonly (number | null)[] | null, words: VisitorsWords): ChartOption => {
  const color = theme.series[0]!;
  return {
    grid: { top: 18 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: theme.border, width: 1 } },
      formatter: (raw: unknown) => {
        const points = raw as { dataIndex: number }[];
        const at = points[0]?.dataIndex ?? 0;
        const rows: TooltipRow[] = [{ color, label: words.now, value: words.count(now[at] ?? 0) }];
        const ghost = before?.[at];
        if (ghost !== undefined && ghost !== null) rows.push({ color: theme.muted, label: words.before, value: words.count(ghost), dashed: true });
        return tooltipHtml(theme, labels[at] ?? "", rows);
      },
    },
    xAxis: { ...categoryAxis(theme, labels), boundaryGap: false },
    yAxis: { ...valueAxis(theme, compactCount), minInterval: 1 },
    series: [
      ...(before ? [ghostLine(theme, words.before, before)] : []),
      { ...lineStyle(theme, color, { area: true }), name: words.now, data: [...now], z: 2, showSymbol: now.length === 1 },
    ],
  };
};
