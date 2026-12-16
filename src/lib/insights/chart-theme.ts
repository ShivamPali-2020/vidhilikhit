import { themeConfig } from "@/config/theme.config";

/**
 * Insights' chart colours and number formats (docs/dashboard/SKILL.md →
 * Insights → Charts). The colours come from `themeConfig.chart` and
 * `themeConfig.colors` for the theme showing, so ECharts and the Tailwind
 * legends (`bg-chart-1`…) agree. Pure, so it's tested.
 */

export type ThemeMode = "light" | "dark";

export type ChartTheme = {
  mode: ThemeMode;
  /** The eight series colours, in their fixed order. */
  series: readonly string[];
  /** The journey's phases, faint (looking) → strong (paid). */
  phases: readonly [string, string, string, string];
  /** The strong end of heat shading. */
  heat: string;
  surface: string;
  subtle: string;
  fg: string;
  muted: string;
  border: string;
};

const SERIES = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;

export const chartTheme = (mode: ThemeMode): ChartTheme => {
  const chart = themeConfig.chart[mode];
  const colors = themeConfig.colors[mode];
  return {
    mode,
    series: SERIES.map((key) => chart[key]),
    phases: [chart["phase-1"], chart["phase-2"], chart["phase-3"], chart["phase-4"]],
    heat: chart.heat,
    surface: colors.surface,
    subtle: colors.subtle,
    fg: colors.fg,
    muted: colors.muted,
    border: colors.border,
  };
};

const channels = (hex: string): [number, number, number] => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16)) as [number, number, number];
};

/** `#6a4ce2` at 10% → `rgba(106,76,226,0.1)` (area washes, hover lifts). */
export const withAlpha = (hex: string, alpha: number): string => `rgba(${channels(hex).join(",")},${alpha})`;

/** A colour part-way from `from` to `to` (0 = from, 1 = to), as hex. */
export const mixHex = (from: string, to: string, share: number): string => {
  const t = Math.min(1, Math.max(0, share));
  const a = channels(from);
  const b = channels(to);
  return `#${a.map((value, at) => Math.round(value + (b[at]! - value) * t).toString(16).padStart(2, "0")).join("")}`;
};

/** Heat shading for a value against the busiest: nothing is `subtle`, anything else fades from the surface into `heat`. */
export const heatColor = (theme: ChartTheme, value: number, max: number): string => {
  if (value <= 0 || max <= 0) return theme.subtle;
  return mixHex(theme.surface, theme.heat, 0.18 + 0.82 * Math.min(1, value / max));
};

const trim = (value: number): string => value.toFixed(1).replace(/\.0$/, "");

/** A count short enough for an axis or a tile: 950, 9,999, 12.9k, 1.2L, 3.4Cr (Indian lakhs and crores). */
export const compactCount = (value: number): string => {
  const size = Math.abs(value);
  if (size < 10_000) return Math.round(value).toLocaleString("en-IN");
  if (size < 100_000) return `${trim(value / 1_000)}k`;
  if (size < 10_000_000) return `${trim(value / 100_000)}L`;
  return `${trim(value / 10_000_000)}Cr`;
};

/** Money (paise) short enough for an axis or a chart label: ₹950, ₹42.3k, ₹1.2L, ₹3.4Cr. */
export const compactMoney = (paise: number): string => {
  const rupees = paise / 100;
  const sign = rupees < 0 ? "−" : "";
  const size = Math.abs(rupees);
  if (size < 1_000) return `${sign}₹${Math.round(size).toLocaleString("en-IN")}`;
  return `${sign}₹${compactCount(size)}`;
};

/**
 * A small trend line's path in a `width` × `height` box (the Pulse band's
 * lines, drawn without the chart library so they paint at once): zero (or
 * the lowest value, when something went below it) sits on the bottom edge,
 * the highest on the top, with `pad` kept clear for the line's width; all
 * zeros lie flat on the bottom. Null with fewer than two points.
 */
export const sparkPath = (values: readonly number[], width: number, height: number, pad = 2): { line: string; area: string; last: { x: number; y: number } } | null => {
  if (values.length < 2) return null;
  const low = Math.min(0, ...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const step = (width - pad * 2) / (values.length - 1);
  const points = values.map((value, at) => ({
    x: pad + at * step,
    y: high === low ? height - pad : pad + (1 - (value - low) / span) * (height - pad * 2),
  }));
  const round = (value: number) => Math.round(value * 100) / 100;
  const line = points.map((point, at) => `${at === 0 ? "M" : "L"}${round(point.x)} ${round(point.y)}`).join(" ");
  const first = points[0]!;
  const last = points.at(-1)!;
  return { line, area: `${line} L${round(last.x)} ${height} L${round(first.x)} ${height} Z`, last: { x: round(last.x), y: round(last.y) } };
};
