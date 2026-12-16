import type { JourneyOutcome } from "@/types";
import type { ChartOption } from "./chart-options";
import { tooltipHtml } from "./chart-options";
import type { ChartTheme } from "./chart-theme";
import { mixHex, withAlpha } from "./chart-theme";
import { OUTCOMES, type FlowGraph } from "./journey-path";

/**
 * The Journey's Flow as an ECharts Sankey (docs/dashboard/SKILL.md → Insights
 * → Journey): sources on the left in one quiet colour (their order changes
 * with the period, so they don't take series colours), outcomes on the right
 * in the journey's phase colours (looked around faint → booked strong), and
 * each band in its outcome's colour. Labels are "Instagram · 120". Pure, so
 * it's tested.
 */

/** An outcome's colour: its place on the phase ramp. */
export const outcomeColor = (theme: ChartTheme, outcome: JourneyOutcome): string => theme.phases[OUTCOMES.indexOf(outcome)]!;

type Words = { source: (key: string) => string; outcome: (key: JourneyOutcome) => string; visits: string; count: (value: number) => string };

type NodeParams = { dataType?: string; name?: string; value?: number; data?: { source?: string; target?: string; value?: number } };

export const flowOption = (theme: ChartTheme, graph: FlowGraph, words: Words): ChartOption => {
  const sourceColor = mixHex(theme.muted, theme.surface, 0.25);
  const label = new Map(graph.nodes.map((node) => [node.id, node.kind === "source" ? words.source(node.key) : words.outcome(node.key as JourneyOutcome)]));
  const colorOf = new Map(graph.nodes.map((node) => [node.id, node.kind === "source" ? sourceColor : outcomeColor(theme, node.key as JourneyOutcome)]));
  const visitsOf = new Map(graph.nodes.map((node) => [node.id, node.visits]));
  return {
    tooltip: {
      trigger: "item",
      formatter: (raw: unknown) => {
        const params = raw as NodeParams;
        if (params.dataType === "edge" && params.data?.source && params.data.target) {
          const { source, target } = params.data;
          return tooltipHtml(theme, `${label.get(source) ?? ""} → ${label.get(target) ?? ""}`, [
            { color: colorOf.get(target) ?? theme.muted, label: words.visits, value: words.count(params.data.value ?? 0) },
          ]);
        }
        const id = params.name ?? "";
        return tooltipHtml(theme, label.get(id) ?? "", [{ color: colorOf.get(id) ?? theme.muted, label: words.visits, value: words.count(visitsOf.get(id) ?? 0) }]);
      },
    },
    series: [
      {
        type: "sankey",
        left: 8,
        right: 8,
        top: 8,
        bottom: 8,
        nodeWidth: 12,
        nodeGap: 14,
        nodeAlign: "justify",
        draggable: false,
        // Keep the given order (sources by visits, outcomes from least to furthest).
        layoutIterations: 0,
        emphasis: { focus: "adjacency" },
        lineStyle: { curveness: 0.5 },
        label: { color: theme.fg, fontSize: 12 },
        data: graph.nodes.map((node) => ({
          name: node.id,
          itemStyle: { color: colorOf.get(node.id), borderColor: theme.surface, borderWidth: 1, borderRadius: 3 },
          label: { position: node.kind === "source" ? ("right" as const) : ("left" as const), formatter: `${label.get(node.id)} · ${words.count(node.visits)}` },
        })),
        links: graph.links.map((link) => ({
          source: link.source,
          target: link.target,
          value: link.value,
          lineStyle: { color: withAlpha(outcomeColor(theme, link.outcome), 0.42) },
        })),
      },
    ],
  };
};
