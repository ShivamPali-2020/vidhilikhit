"use client";

import { useMemo } from "react";
import { flowOption } from "@/lib/insights/flow-option";
import { flowGraph } from "@/lib/insights/journey-path";
import type { JourneyFlowLink, JourneyOutcome } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { count } from "../charts";
import { Chart, useChartLook, type ChartPick } from "../kit/Chart";

/** What a tap on the Flow opens: a band (a source into an outcome), a source, or an outcome. */
export type FlowPick = { source: string | null; outcome: JourneyOutcome | null };

/**
 * The Journey's Flow (computers): a Sankey from where visits came from into
 * how far they got. Tapping a band or a box opens its visits.
 */
export function FlowView({ flow, sourceName, onPick }: { flow: readonly JourneyFlowLink[]; sourceName: (key: string) => string; onPick: (pick: FlowPick) => void }) {
  const { content } = useDashboard();
  const w = content.insights.journey;
  const look = useChartLook();
  const graph = useMemo(() => flowGraph(flow), [flow]);
  const option = useMemo(
    () =>
      graph.links.length === 0
        ? null
        : flowOption(look.theme, graph, { source: sourceName, outcome: (key) => w.outcomes[key], visits: w.table.visits, count }),
    [graph, look.theme, sourceName, w],
  );
  const pick = (picked: ChartPick) => {
    if (picked.edge) {
      const link = graph.links[picked.dataIndex];
      if (link) onPick({ source: link.from, outcome: link.outcome });
      return;
    }
    const node = graph.nodes.find((item) => item.id === picked.name);
    if (!node) return;
    onPick(node.kind === "source" ? { source: node.key, outcome: null } : { source: null, outcome: node.key as JourneyOutcome });
  };
  return (
    <div className="space-y-2">
      <Chart
        label={w.flowLabel}
        option={option}
        className="h-80 xl:h-96"
        empty={w.empty}
        onPick={pick}
        table={{
          head: [w.table.source, w.table.outcome, w.table.visits],
          rows: graph.links.map((link) => [sourceName(link.from), w.outcomes[link.outcome], count(link.value)]),
        }}
      />
      <p className="text-xs text-muted">{w.flowNote}</p>
    </div>
  );
}
