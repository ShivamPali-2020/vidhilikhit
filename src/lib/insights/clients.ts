import type { ClientsInsights, ClientStage } from "@/types";
import { barStyle, categoryAxis, ghostLine, tooltipHtml, valueAxis, type ChartOption, type TooltipRow } from "./chart-options";
import { compactCount, heatColor, type ChartTheme } from "./chart-theme";
import type { Sentence } from "./pulse";

/**
 * Insights → Clients (docs/dashboard/SKILL.md → Insights → Clients): the life
 * stages, the come-back grid, new and returning over time, and the takeaway.
 * Pure, so it's tested.
 */

/** The stages in order, each with its fixed series colour (new gold, returning violet, drifting orange, lapsed grey) and whether more is good. */
export const STAGES: readonly { key: ClientStage; slot: number | null; upIsGood: boolean }[] = [
  { key: "new", slot: 1, upIsGood: true },
  { key: "returning", slot: 0, upIsGood: true },
  { key: "drifting", slot: 5, upIsGood: false },
  { key: "lapsed", slot: null, upIsGood: false },
];

/** The come-back grid's columns: months after a client's first booking. */
export const COHORT_MONTHS = [1, 2, 3, 6, 12] as const;

export type CohortCell = { months: number; back: number | null; percent: number | null };
export type CohortRow = { month: string; clients: number; cells: CohortCell[] };

/** Each month's row: every column's count and share (null until it has passed, or with no clients). */
export const cohortRows = (cohorts: ClientsInsights["cohorts"]): CohortRow[] =>
  cohorts.map((row) => ({
    month: row.month,
    clients: row.clients,
    cells: COHORT_MONTHS.map((months, at) => {
      const back = row.back[at] ?? null;
      return { months, back, percent: back === null || row.clients === 0 ? null : Math.round((back / row.clients) * 100) };
    }),
  }));

/** A month needs this many new clients before the takeaway names it. */
export const COHORT_FLOOR = 3;

/**
 * One sentence: the month whose new clients came back most within 3 months
 * (with enough of them, and some came back), else how many are drifting.
 */
export const clientsTakeaway = (data: Pick<ClientsInsights, "cohorts" | "stages">, monthName: (month: string) => string): Sentence | null => {
  const best = cohortRows(data.cohorts)
    .filter((row) => row.clients >= COHORT_FLOOR && (row.cells[2]?.percent ?? 0) > 0)
    .sort((a, b) => b.cells[2]!.percent! - a.cells[2]!.percent! || b.clients - a.clients || b.month.localeCompare(a.month))[0];
  if (best) return { key: "cohort", values: { month: monthName(best.month), percent: best.cells[2]!.percent! } };
  const drifting = data.stages.now.drifting;
  return drifting > 0 ? { key: "drifting", values: { count: drifting.toLocaleString("en-IN") } } : null;
};

/** A cell's shade (the heat colour against 100%) and whether its text should be light or dark on it. */
export const cohortShade = (theme: ChartTheme, percent: number): { background: string; ink: "light" | "dark" } => {
  const background = heatColor(theme, percent, 100);
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(background.slice(at, at + 2), 16) / 255) as [number, number, number];
  const lift = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * lift(r) + 0.7152 * lift(g) + 0.0722 * lift(b);
  return { background, ink: luminance > 0.4 ? "dark" : "light" };
};

type ClientsWords = { new: string; returning: string; before: string; format: (value: number) => string };

/** New and returning clients per bucket, stacked (their stage colours), over all clients per bucket in the period before (dotted). */
export const clientsOption = (
  theme: ChartTheme,
  labels: readonly string[],
  rows: readonly { new: number; returning: number }[],
  before: readonly (number | null)[] | null,
  words: ClientsWords,
): ChartOption => {
  const parts = [
    { key: "new" as const, color: theme.series[1]! },
    { key: "returning" as const, color: theme.series[0]! },
  ];
  return {
    grid: { top: 18 },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { color: theme.subtle, opacity: 0.6 } },
      formatter: (raw: unknown) => {
        const at = (raw as { dataIndex: number }[])[0]?.dataIndex ?? 0;
        const row = rows[at]!;
        const lines: TooltipRow[] = parts.map((part) => ({ color: part.color, label: words[part.key], value: words.format(row[part.key]) }));
        const ghost = before?.[at];
        if (ghost !== undefined && ghost !== null) lines.push({ color: theme.muted, label: words.before, value: words.format(ghost), dashed: true });
        return tooltipHtml(theme, labels[at] ?? "", lines);
      },
    },
    xAxis: categoryAxis(theme, labels),
    yAxis: valueAxis(theme, compactCount),
    series: [
      ...parts.map((part) => ({
        type: "bar" as const,
        name: words[part.key],
        stack: "clients",
        data: rows.map((row) => row[part.key]),
        ...barStyle(theme, part.color, { stacked: true }),
      })),
      ...(before ? [ghostLine(theme, words.before, before)] : []),
    ],
  };
};
