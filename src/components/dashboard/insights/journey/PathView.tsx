"use client";

import { ArrowDown, ChevronRight, TrendingDown } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import type { PathRow } from "@/lib/insights/journey-path";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { JourneyPathStep } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { count } from "../charts";

/** The phase colours as Tailwind classes (looking → booking → paying → paid), written out whole for Tailwind. */
export const PHASE_BG = { 1: "bg-chart-phase-1", 2: "bg-chart-phase-2", 3: "bg-chart-phase-3", 4: "bg-chart-phase-4" } as const;

const percent = (value: number) => (value >= 10 || value === 0 ? Math.round(value).toString() : value.toFixed(1));

/** Between two steps: how many went no further, and the share that came on; the biggest drop in rose. */
function Gap({ row }: { row: PathRow }) {
  const { content } = useDashboard();
  const w = content.insights.journey;
  if (row.left === 0 && row.kept === null) return <div aria-hidden className="ml-[1.15rem] h-3 border-l border-dashed border-border" />;
  return (
    <div className={cn("ml-[1.15rem] flex items-center gap-2 border-l border-dashed py-1 pl-4 text-xs", row.biggestDrop ? "border-rose-400" : "border-border")}>
      {row.biggestDrop ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
          <TrendingDown className="size-3.5" aria-hidden />
          {w.biggestDrop}
        </span>
      ) : (
        <ArrowDown className="size-3.5 text-muted" aria-hidden />
      )}
      <span className={cn("tabular-nums", row.biggestDrop ? "font-medium text-rose-700 dark:text-rose-300" : "text-muted")}>{fillTemplate(w.left, { count: count(row.left) })}</span>
      {row.kept !== null ? <span className="tabular-nums text-muted">· {fillTemplate(w.kept, { percent: percent(row.kept) })}</span> : null}
    </div>
  );
}

/**
 * The Journey's Path: one row per step with a bar in its phase's colour (its
 * share of all visits), the period before as a dashed mark, and between rows
 * how many went no further. Tapping a step opens its visits (only while
 * visits are kept: `canOpen`).
 */
export function PathView({ rows, exact, canOpen, onOpen }: { rows: readonly PathRow[]; exact: boolean; canOpen: boolean; onOpen: (step: JourneyPathStep) => void }) {
  const { content } = useDashboard();
  const w = content.insights.journey;
  const still = useReducedMotion();
  const label = (step: JourneyPathStep) => (step === "visits" && !exact ? w.visitorsDaily : w.steps[step]);
  return (
    <ol aria-label={w.pathLabel} className="space-y-0">
      {rows.map((row, at) => {
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-fg">
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full ring-2 ring-surface", PHASE_BG[row.phase])} />
                <span className="truncate">{label(row.step)}</span>
              </span>
              <span className="flex shrink-0 items-baseline gap-2">
                <span className="font-display text-lg font-semibold tabular-nums text-fg">{count(row.visits)}</span>
                {at > 0 ? <span className="hidden text-xs tabular-nums text-muted sm:inline">{fillTemplate(w.ofAll, { percent: percent(row.share) })}</span> : null}
                {canOpen ? <ChevronRight className="size-4 self-center text-muted transition-transform group-hover:translate-x-0.5" aria-hidden /> : null}
              </span>
            </div>
            <div className="relative mt-2 h-3 rounded-full bg-subtle">
              <m.div
                className={cn("h-full origin-left rounded-full", PHASE_BG[row.phase])}
                style={{ width: `${row.visits > 0 ? Math.max(row.share, 1.5) : 0}%` }}
                initial={still ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.55, delay: at * 0.05, ease: [0.22, 1, 0.36, 1] }}
              />
              {row.beforeShare !== null ? (
                <span aria-hidden className="absolute -bottom-1 -top-1 w-0 border-l-2 border-dashed border-fg/45" style={{ left: `${Math.min(row.beforeShare, 99.5)}%` }} />
              ) : null}
            </div>
            {row.before !== null ? <span className="sr-only">{fillTemplate(w.before, { count: count(row.before) })}</span> : null}
          </>
        );
        return (
          <li key={row.step}>
            {at > 0 ? <Gap row={row} /> : null}
            {canOpen ? (
              <button
                type="button"
                onClick={() => onOpen(row.step)}
                title={fillTemplate(w.open, { step: label(row.step) })}
                className="group block w-full rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {body}
              </button>
            ) : (
              <div className="px-3 py-2.5">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
