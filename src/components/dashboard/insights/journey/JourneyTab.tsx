"use client";

import { Layers, MessageCircle, Phone, RotateCw, UserRoundSearch, WandSparkles, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadJourney, loadRecentVisitors, loadRows } from "@/lib/dashboard/insights-data";
import { sourceName } from "@/lib/insights/client-visits";
import { journeyTakeaway, pathRows } from "@/lib/insights/journey-path";
import type { InsightsRange } from "@/lib/insights/periods";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { InterestedRowItem, JourneyExtra, JourneyFilter, JourneyInsights, JourneyPathStep, RecentVisitorRowItem, RowsPage, VisitFilter } from "@/types";
import { useDashboard } from "../../DashboardShell";
import type { TabCache } from "../kit/useTabData";
import { Panel, Segmented } from "../../ui/controls";
import { count, How } from "../charts";
import { InterestedLine, RecentVisitorLine, type Drill } from "../command/DrillPanel";
import { Shimmer, Takeaway } from "../kit/parts";
import { FlowView, type FlowPick } from "./FlowView";
import { PathView } from "./PathView";

type Device = NonNullable<JourneyFilter["device"]>;
/** The last answer (kept on screen, dimmed, while the next loads): loading while its `key` isn't the one wanted. */
type Load = { key: string; status: "error" | "ready"; data: JourneyInsights | null };

const DEVICES: readonly Device[] = ["mobile", "tablet", "desktop"];
const chip =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** One source chip (with its visits), pressed when chosen. */
function SourceChip({ label, visits, on, onClick }: { label: string; visits?: number; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn(chip, on ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50")}>
      {label}
      {visits === undefined ? null : <span className={cn("rounded-full px-1.5 text-xs tabular-nums", on ? "bg-white/15" : "bg-subtle text-muted")}>{count(visits)}</span>}
    </button>
  );
}

/** Chats, calls, free tools and plans: each opens its visits. */
function OtherWays({ side, canOpen, onOpen }: { side: JourneyInsights["side"]; canOpen: boolean; onOpen: (step: JourneyExtra) => void }) {
  const { content } = useDashboard();
  const w = content.insights.journey.side;
  const rows: { key: JourneyExtra; icon: LucideIcon; value: number; sub?: string; tone: string }[] = [
    { key: "whatsapp", icon: MessageCircle, value: side.whatsapp, tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
    { key: "call", icon: Phone, value: side.call, tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
    {
      key: "tool",
      icon: WandSparkles,
      value: side.tool,
      sub:
        [
          side.toolUsed || side.toolPdf ? fillTemplate(w.toolResults, { used: count(side.toolUsed), pdf: count(side.toolPdf) }) : null,
          side.toolBooked ? fillTemplate(w.toolBooked, { count: count(side.toolBooked) }) : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      tone: "bg-accent/15 text-accent-ink",
    },
    { key: "plan", icon: Layers, value: side.plan, tone: "bg-primary/10 text-primary dark:text-brand-lavender" },
  ];
  return (
    <Panel title={w.title}>
      <ul className="-mx-2 mt-1 space-y-0.5">
        {rows.map((row) => {
          const Icon = row.icon;
          const inner = (
            <>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-2xl", row.tone)}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{w[row.key]}</span>
                {row.sub ? <span className="block text-xs text-muted">{row.sub}</span> : null}
              </span>
              <span className="font-display text-lg font-semibold tabular-nums text-fg">{count(row.value)}</span>
            </>
          );
          return (
            <li key={row.key}>
              {canOpen && row.value > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpen(row.key)}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {inner}
                </button>
              ) : (
                <div className="flex items-center gap-3 px-2 py-2">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** The interested clients: the five latest with WhatsApp and email ready, and See all. */
function Interested({ total, range, exact, serviceNames, onAll }: { total: number; range: InsightsRange; exact: boolean; serviceNames: Record<string, string>; onAll: () => void }) {
  const { content } = useDashboard();
  const w = content.insights.journey.interested;
  const [page, setPage] = useState<{ key: string; page: RowsPage<InterestedRowItem> | null; failed: boolean }>({ key: "", page: null, failed: false });
  const key = `${range.from}|${range.to}|${total}`;

  useEffect(() => {
    if (total === 0) return;
    let active = true;
    loadRows<InterestedRowItem>("interested", range, 5).then(
      (next) => active && setPage({ key, page: next, failed: false }),
      () => active && setPage({ key, page: null, failed: true }),
    );
    return () => {
      active = false;
    };
  }, [key, range, total]);

  const current = page.key === key ? page : null;
  return (
    <Panel title={w.title} text={w.text}>
      <div className="mt-1 space-y-3">
        {!exact ? <p className="text-xs text-muted">{w.older}</p> : null}
        {total === 0 ? (
          <p className="flex items-start gap-2 rounded-2xl bg-subtle/60 px-3.5 py-3 text-sm text-muted">
            <UserRoundSearch className="mt-0.5 size-4 shrink-0" aria-hidden />
            {w.none}
          </p>
        ) : current === null ? (
          <div className="space-y-3">
            {[0, 1, 2].map((at) => (
              <Shimmer key={at} className="h-12" />
            ))}
          </div>
        ) : current.failed || !current.page ? (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {content.insights.command.lists.error}
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {current.page.rows.map((row) => (
              <InterestedLine key={row.id} row={row} serviceNames={serviceNames} />
            ))}
          </ul>
        )}
        {total > 0 ? (
          <Button variant="secondary" className="h-9 w-full px-4" onClick={onAll}>
            {fillTemplate(w.seeAll, { count: count(total) })}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}

/** How many recent visitors the tab shows before See all. */
const RECENT = 6;

/** The latest visitors in the period, narrowed by the chips, each opening their journey; See all opens the rest. */
function RecentVisitors({ range, filter, exact, onAll }: { range: InsightsRange; filter: JourneyFilter; exact: boolean; onAll: (total: number) => void }) {
  const { content } = useDashboard();
  const w = content.insights.journey.recent;
  const [page, setPage] = useState<{ key: string; page: RowsPage<RecentVisitorRowItem> | null; failed: boolean }>({ key: "", page: null, failed: false });
  const [retry, setRetry] = useState(0);
  const key = `${range.from}|${range.to}|${filter.source ?? ""}|${filter.device ?? ""}|${retry}`;

  useEffect(() => {
    let active = true;
    loadRecentVisitors(range, filter, RECENT).then(
      (next) => active && setPage({ key, page: next, failed: false }),
      () => active && setPage({ key, page: null, failed: true }),
    );
    return () => {
      active = false;
    };
  }, [key, range, filter]);

  const current = page.key === key ? page : null;
  const total = current?.page?.total ?? 0;
  return (
    <Panel title={w.title} text={w.text}>
      <div className="mt-1 space-y-3">
        {!exact ? <p className="text-xs text-muted">{w.older}</p> : null}
        {current === null ? (
          <div className="space-y-3">
            {[0, 1, 2].map((at) => (
              <Shimmer key={at} className="h-14" />
            ))}
          </div>
        ) : current.failed || !current.page ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-rose-700 dark:text-rose-300">{content.insights.command.lists.error}</span>
            <Button variant="secondary" className="h-9 px-4" onClick={() => setRetry((value) => value + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.insights.retry}
            </Button>
          </div>
        ) : current.page.rows.length === 0 ? (
          <p className="rounded-2xl bg-subtle/60 px-3.5 py-3 text-sm text-muted">{w.none}</p>
        ) : (
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {current.page.rows.map((row) => (
              <RecentVisitorLine key={row.visitor} row={row} />
            ))}
          </ul>
        )}
        {total > RECENT ? (
          <Button variant="secondary" className="h-9 w-full px-4" onClick={() => onAll(total)}>
            {fillTemplate(w.seeAll, { count: count(total) })}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}

/**
 * Insights → Journey: what a visit does on the website, as a Path (every
 * screen) or a Flow (computers), narrowed by source and device; chats, calls,
 * free tools and plans; the signed-in clients interested who didn't book;
 * and the recent visitors, each opening their journey.
 * One call per period and filter (`insights_journey`), kept in the page's
 * cache until ⟳. Everything opens its visits in the side sheet.
 */
export function JourneyTab({
  range,
  serviceNames,
  cache,
  attempt,
  onDrill,
}: {
  range: InsightsRange;
  serviceNames: Record<string, string>;
  cache: TabCache;
  attempt: number;
  onDrill: (drill: Drill) => void;
}) {
  const { content } = useDashboard();
  const w = content.insights.journey;
  const words = content.insights;
  const [filter, setFilter] = useState<JourneyFilter>({ source: null, device: null });
  const [view, setView] = useState<"path" | "flow">("path");
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<Load>({ key: "", status: "ready", data: null });
  const key = `journey|${range.from}|${range.to}|${filter.source ?? ""}|${filter.device ?? ""}`;

  useEffect(() => {
    let active = true;
    const kept = cache.current.get(key) as JourneyInsights | undefined;
    (kept ? Promise.resolve(kept) : loadJourney(range, filter)).then(
      (data) => {
        cache.current.set(key, data);
        if (active) setLoad({ key, status: "ready", data });
      },
      () => active && setLoad((previous) => ({ key, status: "error", data: previous.data })),
    );
    return () => {
      active = false;
    };
  }, [key, range, filter, cache, attempt, retry]);

  const name = useMemo(() => (source: string) => sourceName(source, { direct: words.direct, other: words.other, unknown: words.unknown }), [words]);
  const data = load.data;
  const loading = load.key !== key;
  const failed = !loading && load.status === "error";
  const again = () => {
    setLoad((previous) => ({ ...previous, key: "" }));
    setRetry((value) => value + 1);
  };
  const rows = useMemo(() => (data ? pathRows(data.path, data.before) : []), [data]);

  if (!data) {
    if (failed) {
      return (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{words.error}</p>
          <Button variant="secondary" className="mt-4" onClick={again}>
            <RotateCw className="size-4" aria-hidden />
            {words.retry}
          </Button>
        </div>
      );
    }
    return (
      <div role="status" aria-label={words.loading} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Shimmer className="h-[30rem]" />
        <div className="space-y-5">
          <Shimmer className="h-56" />
          <Shimmer className="h-56" />
        </div>
      </div>
    );
  }

  const exact = data.exact;
  const stepName = (step: JourneyPathStep) => (step === "visits" && !exact ? w.visitorsDaily : w.steps[step]);
  const takeaway = journeyTakeaway(rows, stepName);
  const narrowed = [filter.source ? name(filter.source) : null, filter.device ? words.devices[filter.device] : null].filter(Boolean).join(" · ");
  const openVisits = (visits: Omit<VisitFilter, "source" | "device"> & Partial<JourneyFilter>, what: string) =>
    onDrill({
      list: "visits",
      range: { from: range.from, to: range.to },
      filter: { source: filter.source, device: filter.device, ...visits },
      title: fillTemplate(w.visitsTitle, { what: [what, narrowed].filter(Boolean).join(" · ") }),
    });
  const openFlow = (pick: FlowPick) => {
    const what = [pick.source ? name(pick.source) : null, pick.outcome ? w.outcomes[pick.outcome] : null].filter(Boolean).join(" → ");
    onDrill({
      list: "visits",
      range: { from: range.from, to: range.to },
      filter: { step: null, outcome: pick.outcome, source: pick.source ?? filter.source, device: filter.device },
      title: fillTemplate(w.visitsTitle, { what: [what, filter.device ? words.devices[filter.device] : null].filter(Boolean).join(" · ") }),
    });
  };
  const sources = filter.source && !data.sources.some((source) => source.key === filter.source) ? [...data.sources, { key: filter.source, visits: 0 }] : data.sources;
  const hasBefore = rows.some((row) => row.beforeShare !== null);
  const flowOn = exact && view === "flow";
  const path = <PathView rows={rows} exact={exact} canOpen={exact} onOpen={(step) => openVisits({ step, outcome: null }, stepName(step))} />;

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {exact ? (
        <div className="space-y-3 rounded-3xl border border-border/85 bg-surface p-3 sm:p-4">
          <div role="group" aria-label={w.filters.sources} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <SourceChip label={w.filters.allSources} on={filter.source === null} onClick={() => setFilter({ ...filter, source: null })} />
            {sources.map((source) => (
              <SourceChip key={source.key} label={name(source.key)} visits={source.visits} on={filter.source === source.key} onClick={() => setFilter({ ...filter, source: source.key })} />
            ))}
          </div>
          <Segmented
            label={w.filters.devices}
            value={filter.device ?? "all"}
            onChange={(value) => setFilter({ ...filter, device: value === "all" ? null : (value as Device) })}
            options={[
              { value: "all", label: w.filters.allDevices },
              ...DEVICES.map((device) => ({ value: device, label: data.devices ? `${words.devices[device]} · ${count(data.devices[device])}` : words.devices[device] })),
            ]}
          />
        </div>
      ) : (
        <p className="rounded-3xl border border-dashed border-border px-5 py-3 text-sm text-muted">{w.dailyTotals}</p>
      )}

      {failed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
          <span className="text-fg">{words.error}</span>
          <Button variant="secondary" className="h-9 px-4" onClick={again}>
            <RotateCw className="size-4" aria-hidden />
            {words.retry}
          </Button>
        </div>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <Panel
            title={flowOn ? w.flowLabel : w.pathLabel}
            actions={
              exact ? (
                <div className="hidden lg:block">
                  <Segmented label={w.views.label} value={view} onChange={setView} options={[{ value: "path", label: w.views.path }, { value: "flow", label: w.views.flow }]} />
                </div>
              ) : null
            }
          >
            <div className="mt-2 space-y-4">
              {rows[0]?.visits === 0 ? (
                <p className="rounded-2xl bg-subtle/60 px-4 py-10 text-center text-sm text-muted">{w.empty}</p>
              ) : flowOn ? (
                <>
                  <div className="hidden lg:block">
                    <FlowView flow={data.flow} sourceName={name} onPick={openFlow} />
                  </div>
                  <div className="lg:hidden">{path}</div>
                </>
              ) : (
                path
              )}
              {!flowOn && hasBefore ? (
                <p className="flex items-center gap-2 px-3 text-xs text-muted">
                  <span aria-hidden className="h-3 w-0 border-l-2 border-dashed border-fg/45" />
                  {w.ghost}
                </p>
              ) : null}
              <Takeaway text={takeaway ? fillTemplate(w.takeaway[takeaway.key], takeaway.values) : null} />
              <How text={flowOn ? w.how.flow : w.how.path} />
            </div>
          </Panel>

          <RecentVisitors
            range={range}
            filter={filter}
            exact={exact}
            onAll={() =>
              onDrill({
                list: "recentVisitors",
                range: { from: range.from, to: range.to },
                filter: { source: filter.source, device: filter.device, step: null, outcome: null },
                title: [content.insights.command.lists.titles.recentVisitors, narrowed].filter(Boolean).join(" · "),
              })
            }
          />
        </div>

        <div className="space-y-5">
          <OtherWays side={data.side} canOpen={exact} onOpen={(step) => openVisits({ step, outcome: null }, w.side[step])} />
          <Interested
            total={data.interested}
            range={range}
            exact={exact}
            serviceNames={serviceNames}
            onAll={() => onDrill({ list: "interested", range: { from: range.from, to: range.to } })}
          />
        </div>
      </div>
    </div>
  );
}
