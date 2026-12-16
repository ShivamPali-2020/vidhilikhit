"use client";

import { ChartColumn, Table2 } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { baseOption, withBase, type ChartOption } from "@/lib/insights/chart-options";
import { chartTheme, type ChartTheme } from "@/lib/insights/chart-theme";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../../DashboardShell";
import { loadECharts } from "./echarts";
import { Shimmer } from "./parts";

/** What a chart is drawn with: the theme showing, whether to animate, the page's font. */
export type ChartLook = { theme: ChartTheme; animate: boolean; font: string };

/** The chart colours for the theme showing (re-made when it's switched), whether to animate, and the page's font. */
export function useChartLook(): ChartLook {
  const { resolvedTheme } = useTheme();
  const still = useReducedMotion();
  const [font] = useState(() => (typeof document === "undefined" ? "system-ui, sans-serif" : getComputedStyle(document.body).fontFamily));
  const mode = resolvedTheme === "dark" ? "dark" : "light";
  return useMemo(() => ({ theme: chartTheme(mode), animate: !still, font }), [mode, still, font]);
}

/** What was tapped in a chart: its series and data point (a bar, a day, a step). */
/** What was tapped: a bar, point or box (`edge` false), or a Sankey band (`edge` true, `dataIndex` its link). */
export type ChartPick = { seriesIndex: number; dataIndex: number; name: string; seriesName: string; edge: boolean };

export type ChartTable = { head: readonly string[]; rows: readonly (readonly string[])[] };

type ChartProps = {
  /** What it shows, for screen readers and the table's caption. */
  label: string;
  /** The chart without the shared base (`baseOption` is merged under it; keep it memoised); null when there's nothing to draw. */
  option: ChartOption | null;
  /** The same numbers as a table: always there for screen readers, shown on "Show as table" (or when the chart can't load). */
  table: ChartTable;
  /** Height, e.g. `h-56 sm:h-72`: the box includes the axis labels. */
  className?: string;
  /** Said instead of the chart when `option` is null. */
  empty?: string;
  /** A bar, point or cell tapped (opens the list behind it). */
  onPick?: (pick: ChartPick) => void;
};

type State = "loading" | "ready" | "failed";

/**
 * One Insights chart, drawn by Apache ECharts (SVG). ECharts is downloaded
 * the first time any chart shows (`loadECharts`), with a placeholder in the
 * chart's shape meanwhile. It follows the theme, resizes with its box, and
 * keeps its last picture while new numbers arrive. Every chart has its
 * numbers as a table: read by screen readers, shown by "Show as table", and
 * shown instead when ECharts can't load.
 */
export function Chart({ label, option, table, className = "h-56 sm:h-72", empty, onPick }: ChartProps) {
  const { content } = useDashboard();
  const w = content.insights.kit;
  const look = useChartLook();
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<ReturnType<Awaited<ReturnType<typeof loadECharts>>["init"]> | null>(null);
  const [state, setState] = useState<State>("loading");
  // Counts each chart made (again after "Show as chart"), so each one gets its picture.
  const [made, setMade] = useState(0);
  const [asTable, setAsTable] = useState(false);
  const drawn = option !== null && !asTable && state !== "failed";

  const picked = useEffectEvent((pick: ChartPick) => onPick?.(pick));

  useEffect(() => {
    if (!drawn || !box.current) return;
    let alive = true;
    let observer: ResizeObserver | null = null;
    let frame = 0;
    loadECharts().then(
      ({ init }) => {
        const element = box.current;
        if (!alive || !element) return;
        const instance = init(element, null, { renderer: "svg" });
        chart.current = instance;
        instance.on("click", (params) => {
          picked({
            seriesIndex: params.seriesIndex ?? 0,
            dataIndex: params.dataIndex ?? 0,
            name: String(params.name ?? ""),
            seriesName: String(params.seriesName ?? ""),
            edge: params.dataType === "edge",
          });
        });
        observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => instance.resize());
        });
        observer.observe(element);
        setState("ready");
        setMade((count) => count + 1);
      },
      () => alive && setState("failed"),
    );
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, [drawn]);

  useEffect(() => {
    if (made === 0 || !option || !chart.current) return;
    chart.current.setOption(withBase(baseOption(look.theme, look), option), { notMerge: true });
  }, [made, option, look]);

  const showTable = asTable || state === "failed";

  return (
    <figure className="relative">
      {option === null ? (
        <p className={cn("grid place-items-center rounded-2xl bg-subtle/60 px-4 text-center text-sm text-muted", className)}>{empty ?? content.insights.nothing}</p>
      ) : showTable ? null : (
        <div className={cn("relative w-full", className)}>
          <div ref={box} aria-hidden className="absolute inset-0" />
          {state === "loading" ? (
            <div className="absolute inset-0">
              <Shimmer className="size-full" />
              <span className="sr-only" role="status">
                {w.drawing}
              </span>
            </div>
          ) : null}
        </div>
      )}
      {state === "failed" && option !== null ? <p className="mb-2 text-xs text-muted">{w.chartFailed}</p> : null}
      <div className={cn(showTable ? "max-h-96 overflow-auto rounded-2xl border border-border/70" : "sr-only")}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{label}</caption>
          <thead className="sticky top-0 bg-subtle text-xs text-muted">
            <tr>
              {table.head.map((cell) => (
                <th key={cell} scope="col" className="px-3 py-2 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {table.rows.map((row, at) => (
              <tr key={at}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row" className="px-3 py-2 font-normal text-fg">
                      {cell}
                    </th>
                  ) : (
                    <td key={index} className="px-3 py-2 tabular-nums text-fg">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {option !== null && state !== "failed" ? (
        <figcaption className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => setAsTable((value) => !value)}
            aria-pressed={asTable}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {asTable ? <ChartColumn className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
            {asTable ? w.showChart : w.showTable}
          </button>
        </figcaption>
      ) : null}
    </figure>
  );
}
