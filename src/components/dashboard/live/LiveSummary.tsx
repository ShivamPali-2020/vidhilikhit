"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../DashboardShell";
import { Shimmer } from "../insights/kit/parts";
import { LiveDot, LiveLine } from "./LiveLine";
import { useLive } from "./useLive";

/** People shown before "+N more". */
const SHOWN = 3;
const count = (value: number) => value.toLocaleString("en-IN");

/**
 * Live now in short, opening the Live page (docs/dashboard/SKILL.md → Live):
 * Home's card (`card`, always there: a quiet line with today's visitors when
 * nobody's on) and Insights' strip above Pulse (`strip`, the first three in a
 * row on computers). Read every 15 seconds while the tab shows (`useLive`).
 * Each person opens their journey when a `PersonJourneyProvider` is around.
 */
export function LiveSummary({ variant, serviceNames }: { variant: "card" | "strip"; serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const w = content.live;
  const live = useLive();
  const data = live.status === "ready" ? live.data : null;
  const on = data !== null && data.count > 0;
  const strip = variant === "strip";
  const today = data ? (data.today === 1 ? w.todayOne : fillTemplate(w.today, { count: count(data.today) })) : null;

  return (
    <section
      aria-labelledby={`live-${variant}`}
      className={cn(
        "rounded-3xl border bg-surface shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)]",
        on ? "border-emerald-600/25 bg-[radial-gradient(70%_100%_at_0%_0%,rgb(16_185_129/0.09),transparent_70%)] bg-no-repeat" : "border-border/85",
        strip ? "px-4 py-3 sm:px-5" : "p-5",
      )}
    >
      <div className="flex items-center gap-3">
        <span className={cn("grid shrink-0 place-items-center rounded-xl", strip ? "size-8" : "size-10", on ? "bg-emerald-500/15" : "bg-subtle")}>
          {on ? <LiveDot /> : <span aria-hidden className="size-2.5 rounded-full border-2 border-muted/60" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`live-${variant}`} className={cn("font-display font-semibold text-fg", strip ? "text-base" : "text-xl")}>
            {live.status === "loading" ? w.nowTitle : on ? fillTemplate(w.card.title, { count: count(data.count) }) : w.none}
          </h2>
          {live.status === "error" ? (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
              {w.error}
            </p>
          ) : today ? (
            <p className="text-xs text-muted">{today}</p>
          ) : null}
        </div>
        <Link
          href="/dashboard/live/"
          className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-1 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {on && data.count > SHOWN ? fillTemplate(w.card.seeAll, { count: count(data.count) }) : w.card.open}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      {live.status === "loading" ? (
        <Shimmer className={cn("mt-3", strip ? "h-10" : "h-14")} />
      ) : on ? (
        <ul className={cn("mt-2", strip ? "-mx-2 grid gap-x-3 lg:grid-cols-3" : "-mx-2")}>
          {data.rows.slice(0, SHOWN).map((row) => (
            <li key={row.visitor}>
              <LiveLine row={row} now={live.status === "ready" ? live.at : 0} serviceNames={serviceNames} compact />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
