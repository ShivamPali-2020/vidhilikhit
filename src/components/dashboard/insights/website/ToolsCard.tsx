"use client";

import { CalendarDays, ChevronRight, Flame, HeartHandshake, MessageSquareHeart, MoonStar, Orbit, UserRoundSearch, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import type { RashiSlug } from "@/config/horoscope.config";
import { loadTools } from "@/lib/dashboard/insights-data";
import type { InsightsRange } from "@/lib/insights/periods";
import { cardLine, RASHI_PERIODS, rashiBoard, toolsTakeaway, toolStepRows, type ToolStepRow } from "@/lib/insights/tools";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { FreeToolKey, RashiPeriod, ToolDrillStep, ToolFunnel, ToolsInsights, ToolStep } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel } from "../../ui/controls";
import { count, How } from "../charts";
import { ToolPersonLine, type Drill } from "../command/DrillPanel";
import { PHASE_BG } from "../journey/PathView";
import { Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";

const ICONS: Record<FreeToolKey, { icon: LucideIcon; tone: string }> = {
  kundli: { icon: Orbit, tone: "bg-primary/10 text-primary dark:text-brand-lavender" },
  milan: { icon: HeartHandshake, tone: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
  manglik: { icon: Flame, tone: "bg-orange-500/10 text-orange-700 dark:text-orange-300" },
  panchang: { icon: CalendarDays, tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  rashifal: { icon: MoonStar, tone: "bg-accent/15 text-accent-ink" },
};

/** One step of a tool: its label, visitors and share, and a slim bar in its phase's colour with the period before as a dashed mark. Opens its visits (`onOpen`) while visits are kept. */
function Step({ tool, row, onOpen }: { tool: FreeToolKey; row: ToolStepRow; onOpen: ((step: ToolStep) => void) | null }) {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  const label = tool === "rashifal" && row.step === "used" ? t.rashifalUsed : t.steps[row.step];
  const body = (
    <>
      <span className="flex items-center justify-between gap-1 text-xs text-muted">
        <span className="truncate">{label}</span>
        {onOpen ? <ChevronRight className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /> : null}
      </span>
      <span className="mt-0.5 flex items-baseline gap-1.5">
        <span className="font-display text-xl font-semibold tabular-nums text-fg">{row.value === null ? "-" : count(row.value)}</span>
        {row.step !== "opened" && row.value !== null ? <span className="text-xs tabular-nums text-muted">{row.share}%</span> : null}
      </span>
      <span className="relative mt-2 block h-1.5 rounded-full bg-subtle">
        <span className={cn("block h-full rounded-full transition-[width] duration-500", PHASE_BG[row.phase])} style={{ width: `${row.value ? Math.max(row.share, 3) : 0}%` }} />
        {row.beforeShare !== null ? (
          <span aria-hidden title={fillTemplate(t.before, { percent: row.beforeShare })} className="absolute -bottom-1 -top-1 w-0 border-l-2 border-dashed border-fg/45" style={{ left: `${Math.min(row.beforeShare, 99)}%` }} />
        ) : null}
      </span>
      {row.beforeShare !== null ? <span className="sr-only">{fillTemplate(t.before, { percent: row.beforeShare })}</span> : null}
    </>
  );
  return onOpen && row.value ? (
    <button
      type="button"
      onClick={() => onOpen(row.step)}
      title={fillTemplate(t.openStep, { tool: t.names[tool], step: label })}
      className="group block rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {body}
    </button>
  ) : (
    <div className="px-2 py-1.5">{body}</div>
  );
}

/** Rashifal's most read signs: twelve bars in the zodiac's order, one period at a time (or all), the top one named. */
function SignBoard({ rashis }: { rashis: ToolsInsights["rashis"] }) {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  const [period, setPeriod] = useState<RashiPeriod | "all">("all");
  const board = rashiBoard(rashis, period);
  const name = (rashi: RashiSlug) => t.rashis[rashi];
  return (
    <div className="mt-3 rounded-2xl bg-subtle/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{t.signsTitle}</p>
        <div role="group" aria-label={t.signsTitle} className="flex flex-wrap gap-1">
          {(["all", ...RASHI_PERIODS] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={period === key}
              onClick={() => setPeriod(key)}
              className={cn(
                "h-7 rounded-full px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                period === key ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-fg",
              )}
            >
              {t.periods[key]}
            </button>
          ))}
        </div>
      </div>
      {board.total === 0 ? (
        <p className="mt-3 text-sm text-muted">{t.signsNone}</p>
      ) : (
        <>
          <ol aria-label={t.signsLabel} className="mt-3 grid h-28 grid-cols-12 items-end gap-1">
            {board.signs.map((sign) => {
              const top = board.top?.rashi === sign.rashi;
              return (
                <li key={sign.rashi} className="flex h-full flex-col items-center justify-end gap-1" title={`${name(sign.rashi)}: ${count(sign.visitors)}`}>
                  <span className="sr-only">{`${name(sign.rashi)}: ${count(sign.visitors)}`}</span>
                  <span aria-hidden className="text-[10px] font-semibold tabular-nums text-muted">{sign.visitors > 0 ? count(sign.visitors) : ""}</span>
                  <span
                    aria-hidden
                    className={cn("w-full max-w-6 rounded-t-md transition-[height] duration-500", top ? "bg-accent" : "bg-chart-1/70")}
                    style={{ height: `${sign.visitors > 0 ? Math.max((sign.visitors / board.most) * 100, 6) : 0}%`, maxHeight: "calc(100% - 1.75rem)" }}
                  />
                  <span aria-hidden className={cn("w-full truncate text-center text-[10px]", top ? "font-semibold text-fg" : "text-muted")}>
                    {name(sign.rashi).slice(0, 3)}
                  </span>
                </li>
              );
            })}
          </ol>
          {board.top ? <p className="mt-2 text-sm text-fg">{fillTemplate(t.signsTop, { rashi: name(board.top.rashi as RashiSlug), percent: board.top.share })}</p> : null}
        </>
      )}
    </div>
  );
}

/** The corner nudge card under a tool's steps: saw it → asked, tapped Book, booked after, each a share of those who saw it. "Saw it" opens those visits while visits are kept. */
function CardLine({ tool, now, onOpen }: { tool: FreeToolKey; now: ToolFunnel; onOpen: ((step: ToolDrillStep) => void) | null }) {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  const line = cardLine(now.card);
  if (!line) return null;
  const seen = fillTemplate(t.card.seen, { count: count(line.seen) });
  const parts = [
    fillTemplate(t.card.asked, { count: count(line.asked.value), percent: line.asked.percent }),
    fillTemplate(t.card.book, { count: count(line.book.value), percent: line.book.percent }),
    ...(line.booked ? [fillTemplate(t.card.booked, { count: count(line.booked.value), percent: line.booked.percent })] : []),
  ];
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-subtle/50 px-3 py-2 text-xs text-muted">
      <MessageSquareHeart className="size-3.5 shrink-0 text-accent-ink" aria-hidden />
      <span className="font-medium text-fg">{t.card.title}</span>
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen("card")}
          title={fillTemplate(t.openStep, { tool: t.names[tool], step: t.steps.card })}
          className="rounded font-medium text-accent-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {seen}
        </button>
      ) : (
        <span>{seen}</span>
      )}
      {parts.map((part) => (
        <span key={part} className="tabular-nums">
          · {part}
        </span>
      ))}
    </p>
  );
}

/** One tool: its icon and name, how many opened it, its steps and its nudge card. */
function ToolRow({ now, before, rashis, onOpen }: { now: ToolFunnel; before: ToolFunnel | null; rashis: ToolsInsights["rashis"]; onOpen: ((step: ToolDrillStep) => void) | null }) {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  const { icon: Icon, tone } = ICONS[now.key];
  const rows = toolStepRows(now, before);
  return (
    <li className="py-4 first:pt-1 last:pb-1">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-2xl", tone)}>
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <span className="truncate font-medium text-fg">{t.names[now.key]}</span>
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted">{fillTemplate(t.openedCount, { count: count(now.opened) })}</span>
      </div>
      <div className={cn("mt-2 grid gap-1", rows.length === 5 ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4")}>
        {rows.map((row) => (
          <Step key={row.step} tool={now.key} row={row} onOpen={onOpen} />
        ))}
      </div>
      <CardLine tool={now.key} now={now} onOpen={onOpen} />
      {now.key === "rashifal" ? <SignBoard rashis={rashis} /> : null}
    </li>
  );
}

/** The five latest signed-in clients to follow up with, WhatsApp and email ready, and See all. */
function FollowUp({ data, onAll }: { data: ToolsInsights; onAll: () => void }) {
  const { content } = useDashboard();
  const f = content.insights.website.tools.follow;
  const { total, rows } = data.follow;
  return (
    <div className="rounded-3xl border border-border/80 bg-bg/40 p-4">
      <p className="font-medium text-fg">{f.title}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">{f.text}</p>
      {!data.exact ? <p className="mt-2 text-xs text-muted">{f.older}</p> : null}
      {total === 0 ? (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-subtle/60 px-3.5 py-3 text-sm text-muted">
          <UserRoundSearch className="mt-0.5 size-4 shrink-0" aria-hidden />
          {f.none}
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border/70">
            {rows.map((row) => (
              <ToolPersonLine key={row.id} row={row} />
            ))}
          </ul>
          <Button variant="secondary" className="mt-3 h-9 w-full px-4" onClick={onAll}>
            {fillTemplate(f.seeAll, { count: count(total) })}
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * Insights → Website → Free tools: each tool's steps (opened → got a result →
 * PDF → asked → booked; Rashifal: opened → read a sign → asked → booked, with
 * its most read signs), its nudge card's line, the period before as dashed marks, one takeaway, and the signed-in
 * clients to follow up with. Its own call (`insights_tools`), kept like the
 * tabs; each step opens its visits while visits are kept.
 */
export function ToolsCard({ range, cache, attempt, onDrill }: { range: InsightsRange; cache: TabCache; attempt: number; onDrill: (drill: Drill) => void }) {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  const { data, loading, failed, again } = useTabData(`tools|${range.from}|${range.to}|${range.prevFrom}`, () => loadTools(range), cache, attempt);
  const span = { from: range.from, to: range.to };
  const openStep = (tool: FreeToolKey) => (step: ToolDrillStep) =>
    onDrill({
      list: "toolVisits",
      range: span,
      tool: { tool, step },
      title: fillTemplate(t.drillTitle, { tool: t.names[tool], step: tool === "rashifal" && step === "used" ? t.rashifalUsed : t.steps[step] }),
    });

  return (
    <Panel title={t.title} text={t.text}>
      {!data ? (
        failed ? (
          <TabFailed onRetry={again} />
        ) : (
          <div role="status" aria-label={content.insights.loading} className="mt-2 grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Shimmer className="h-80" />
            <Shimmer className="h-64" />
          </div>
        )
      ) : (
        <div className={cn("mt-1 space-y-4 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
          {failed ? <TabFailed onRetry={again} /> : null}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div>
              <ul className="divide-y divide-border/70">
                {data.tools.map((tool) => (
                  <ToolRow
                    key={tool.key}
                    now={tool}
                    before={data.before?.find((row) => row.key === tool.key) ?? null}
                    rashis={data.rashis}
                    onOpen={data.exact ? openStep(tool.key) : null}
                  />
                ))}
              </ul>
              {!data.exact ? <p className="mt-2 text-xs text-muted">{t.bookedOlder}</p> : null}
            </div>
            <FollowUp data={data} onAll={() => onDrill({ list: "toolPeople", range: span })} />
          </div>
          <Takeaway text={toolsTakeaway(data, { names: t.names, booked: t.takeawayBooked, results: t.takeawayResults })} />
          <How text={t.how} />
        </div>
      )}
    </Panel>
  );
}
