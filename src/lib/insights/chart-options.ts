import type { BarSeriesOption, HeatmapSeriesOption, LineSeriesOption, SankeySeriesOption } from "echarts/charts";
import type { CalendarComponentOption, GridComponentOption, MarkLineComponentOption, TooltipComponentOption, VisualMapComponentOption } from "echarts/components";
import type { ComposeOption } from "echarts/core";
import { withAlpha, type ChartTheme } from "./chart-theme";

/**
 * The pieces every Insights chart is built from (docs/dashboard/SKILL.md →
 * Insights → Charts), so they all look and behave alike: quiet hairline
 * grids, thin marks, one tooltip listing every series with the value first,
 * the period before as a dotted "ghost" line and goals as a dashed line with
 * their name and number. Pure (options only; `Chart` draws them), so it's
 * tested.
 */

/** Everything an Insights chart's option may hold (the chart types and parts loaded by `kit/echarts-setup.ts`). */
export type ChartOption = ComposeOption<
  BarSeriesOption | LineSeriesOption | SankeySeriesOption | HeatmapSeriesOption | GridComponentOption | TooltipComponentOption | MarkLineComponentOption | CalendarComponentOption | VisualMapComponentOption
>;

/** Text for the tooltip's HTML: names come from links' tags and clients, so they're never trusted. */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export type TooltipRow = { color: string; label: string; value: string; dashed?: boolean };

/** One tooltip: the title, then a row per series (a short line in its colour, the value in bold, then its name). */
export const tooltipHtml = (theme: ChartTheme, title: string, rows: readonly TooltipRow[]): string => {
  const key = (row: TooltipRow) =>
    `<span style="display:inline-block;width:12px;height:0;border-top:2px ${row.dashed ? "dashed" : "solid"} ${row.color};vertical-align:middle;margin-right:8px"></span>`;
  const lines = rows
    .map((row) => `<div style="display:flex;align-items:center;gap:2px;margin-top:4px">${key(row)}<b style="color:${theme.fg};font-weight:600">${escapeHtml(row.value)}</b><span style="color:${theme.muted};margin-left:6px">${escapeHtml(row.label)}</span></div>`)
    .join("");
  return `<div style="font-size:12px;line-height:1.35"><div style="color:${theme.muted};font-size:11px">${escapeHtml(title)}</div>${lines}</div>`;
};

/**
 * What every chart starts from: the page's font, gentle growth on first
 * draw (none when the device asks for less motion), room for the axis
 * labels, and the tooltip: confined to the chart (ECharts opens it on hover,
 * and on a tap on phones).
 */
export const baseOption = (theme: ChartTheme, { animate, font }: { animate: boolean; font: string }): ChartOption => ({
  animation: animate,
  animationDuration: 700,
  animationEasing: "cubicOut",
  textStyle: { fontFamily: font, color: theme.muted },
  grid: { left: 4, right: 12, top: 14, bottom: 4, outerBoundsMode: "same", outerBoundsContain: "axisLabel" },
  tooltip: {
    confine: true,
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: theme.fg, fontFamily: font },
    extraCssText: `border-radius:14px;box-shadow:0 12px 32px -12px ${withAlpha(theme.fg, 0.35)}`,
  },
});

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A chart's own option over the base: `grid`, `tooltip` and `textStyle` are merged one level down, so a chart can change one setting and keep the rest. */
export const withBase = (base: ChartOption, option: ChartOption): ChartOption => {
  const merged: Record<string, unknown> = { ...base, ...option };
  for (const key of ["grid", "tooltip", "textStyle"] as const) {
    const under = (base as Record<string, unknown>)[key];
    const over = (option as Record<string, unknown>)[key];
    if (isPlain(under) && isPlain(over)) merged[key] = { ...under, ...over };
  }
  return merged as ChartOption;
};

/** The axis along the bottom: labels in the secondary ink, a hairline baseline, no ticks, labels that would collide hidden. */
export const categoryAxis = (theme: ChartTheme, labels: readonly string[]) => ({
  type: "category" as const,
  data: [...labels],
  axisLine: { lineStyle: { color: theme.border, width: 1 } },
  axisTick: { show: false },
  axisLabel: { color: theme.muted, fontSize: 11, hideOverlap: true, margin: 10 },
});

/** The value axis: solid hairline grid, short labels (`compactCount` / `compactMoney`), no axis line. */
export const valueAxis = (theme: ChartTheme, format: (value: number) => string) => ({
  type: "value" as const,
  splitNumber: 4,
  axisLine: { show: false },
  axisTick: { show: false },
  splitLine: { lineStyle: { color: theme.border, width: 1, type: "solid" as const } },
  axisLabel: { color: theme.muted, fontSize: 11, formatter: (value: number) => format(value) },
});

/** Bars: at most 24 px thick, rounded at the data end only. Stacked segments get a 1 px surface edge, which makes the 2 px gap between neighbours. */
export const barStyle = (theme: ChartTheme, color: string, { stacked = false, below = false }: { stacked?: boolean; below?: boolean } = {}) => ({
  barMaxWidth: 24,
  itemStyle: stacked
    ? { color, borderColor: theme.surface, borderWidth: 1, borderRadius: 0 }
    : { color, borderRadius: below ? [0, 0, 4, 4] : [4, 4, 0, 0] },
});

/** A series line: 2 px, round ends, no dots except where the data asks for one (with a 2 px surface ring); an optional 10% wash under it. */
export const lineStyle = (theme: ChartTheme, color: string, { area = false }: { area?: boolean } = {}): LineSeriesOption => ({
  type: "line",
  showSymbol: false,
  symbol: "circle",
  symbolSize: 9,
  lineStyle: { color, width: 2, cap: "round", join: "round" },
  itemStyle: { color, borderColor: theme.surface, borderWidth: 2 },
  emphasis: { focus: "none", scale: 1.2 },
  ...(area ? { areaStyle: { color: withAlpha(color, 0.1) } } : {}),
});

/** The period before, behind this period's line: dotted, in the secondary ink, in the tooltip as "Before". */
export const ghostLine = (theme: ChartTheme, name: string, data: readonly (number | null)[]): LineSeriesOption => ({
  type: "line",
  name,
  data: [...data],
  z: 1,
  showSymbol: false,
  symbol: "none",
  lineStyle: { color: theme.muted, width: 1.5, type: [2, 4], cap: "round", opacity: 0.8 },
  emphasis: { disabled: true },
});

/** A goal or average across the chart: 1.5 px dashed in the secondary ink, ending in its name and number. */
export const referenceLine = (theme: ChartTheme, label: string, value: number): MarkLineComponentOption => ({
  silent: true,
  symbol: "none",
  lineStyle: { color: theme.muted, width: 1.5, type: [6, 4] },
  label: { position: "insideEndTop", color: theme.muted, fontSize: 11, formatter: label },
  data: [{ yAxis: value }],
});

export type TrendWords = { now: string; before: string; format: (value: number) => string };

/**
 * A number over time: this period's line (its colour, a faint wash under it)
 * over the period before's dotted ghost, matched point by point, with one
 * tooltip for both. `axis` shortens the value axis' labels (`compactCount`,
 * `compactMoney`).
 */
export const trendOption = (
  theme: ChartTheme,
  labels: readonly string[],
  now: readonly number[],
  before: readonly (number | null)[] | null,
  words: TrendWords,
  { color = theme.series[0]!, axis }: { color?: string; axis: (value: number) => string },
): ChartOption => ({
  grid: { top: 18 },
  tooltip: {
    trigger: "axis",
    axisPointer: { type: "line", lineStyle: { color: theme.border, width: 1 } },
    formatter: (raw: unknown) => {
      const points = raw as { dataIndex: number }[];
      const at = points[0]?.dataIndex ?? 0;
      const rows: TooltipRow[] = [{ color, label: words.now, value: words.format(now[at] ?? 0) }];
      const ghost = before?.[at];
      if (ghost !== undefined && ghost !== null) rows.push({ color: theme.muted, label: words.before, value: words.format(ghost), dashed: true });
      return tooltipHtml(theme, labels[at] ?? "", rows);
    },
  },
  xAxis: { ...categoryAxis(theme, labels), boundaryGap: false },
  yAxis: { ...valueAxis(theme, axis), minInterval: 1 },
  series: [
    ...(before ? [ghostLine(theme, words.before, before)] : []),
    { ...lineStyle(theme, color, { area: true }), name: words.now, data: [...now], z: 2, showSymbol: now.length === 1 },
  ],
});
