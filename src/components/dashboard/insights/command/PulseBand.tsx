"use client";

import { ArrowDownRight, ArrowUpRight, FlaskConical, Info, Minus, Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { Logo } from "@/components/common/logo/Logo";
import { pulseMetrics, pulseSummary, type Metric } from "@/lib/insights/pulse";
import { trendOf } from "@/lib/insights/view";
import { fillTemplate, formatDayMonth } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AttentionItem, PulseInsights, RowsList } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { InfoTip } from "../kit/InfoTip";
import { Sparkline } from "../kit/parts";
import { PaceBar } from "./PaceBar";
import { useCountUp } from "./useCountUp";

const count = (value: number) => Math.round(value).toLocaleString("en-IN");

/**
 * The change since before, on the indigo band: green-ish when it went the
 * good way. Always one row of the same height (empty when there's nothing to
 * compare), so every number on the band lines up.
 */
function Change({ metric, format }: { metric: Metric; format: (value: number) => string }) {
  const { content } = useDashboard();
  const w = content.insights;
  const trend = metric.before === null ? null : trendOf(metric.now, metric.before);
  if (metric.before === null || !trend || trend.tone === "none") return <span aria-hidden className="block h-6" />;
  const Icon = trend.tone === "up" ? ArrowUpRight : trend.tone === "down" ? ArrowDownRight : Minus;
  const words = trend.tone === "up" ? fillTemplate(w.up, { percent: trend.percent }) : trend.tone === "down" ? fillTemplate(w.down, { percent: trend.percent }) : trend.tone === "same" ? w.same : w.fresh;
  return (
    <span className="flex h-6 min-w-0 items-center gap-x-2 overflow-hidden whitespace-nowrap text-xs">
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums",
          trend.tone === "up" && "bg-emerald-400/15 text-emerald-200",
          trend.tone === "down" && "bg-rose-400/15 text-rose-200",
          (trend.tone === "same" || trend.tone === "fresh") && "bg-white/10 text-brand-lavender",
        )}
      >
        {trend.tone === "fresh" ? null : <Icon className="size-3" aria-hidden />}
        {words}
      </span>
      {trend.tone === "fresh" ? null : <span className="truncate tabular-nums text-brand-lavender/80">{fillTemplate(w.command.before, { value: format(metric.before) })}</span>}
    </span>
  );
}

/** One number on the band: tap it to open the list behind it. The first is the hero (bigger, full width on phones). */
function MetricTile({ metric, hero, onOpen, money, bestDay }: { metric: Metric; hero: boolean; onOpen: (list: RowsList) => void; money: (paise: number) => string; bestDay: string | null }) {
  const { content } = useDashboard();
  const w = content.insights.command;
  const still = useReducedMotion();
  const shown = useCountUp(metric.now, !still);
  const format = (value: number) => (metric.key === "money" ? money(Math.round(value / 100) * 100) : metric.key === "rate" ? `${value.toFixed(1)}%` : count(value));
  const label = w.metrics[metric.key];
  return (
    <div className={cn("relative flex min-w-0 flex-col gap-2 rounded-3xl bg-white/[0.04] p-4 ring-1 ring-white/10 lg:rounded-none lg:bg-transparent lg:px-5 lg:py-1 lg:ring-0", hero ? "col-span-2 lg:flex-[1.5] lg:pl-0" : "lg:flex-1")}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1 text-sm font-medium text-brand-lavender">
          <span className="truncate">{label}</span>
          <InfoTip text={w.how[metric.key]} label={fillTemplate(w.howOf, { what: label })} className="-m-1 shrink-0 p-1 text-brand-lavender/60 hover:text-brand-ivory focus-visible:ring-brand-gold">
            <Info className="size-3.5" aria-hidden />
          </InfoTip>
        </p>
        {metric.best ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-gold/15 px-2 py-0.5 text-[11px] font-semibold text-brand-gold motion-safe:animate-[halo_1.6s_ease-out_2]">
            <Sparkles className="size-3" aria-hidden />
            {metric.key === "visitors" && bestDay ? fillTemplate(w.busiestDay, { day: bestDay }) : w.bestMonth}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onOpen(metric.list)}
        aria-label={fillTemplate(w.open, { what: label })}
        className="group -mx-1 w-fit rounded-xl px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
      >
        <span aria-hidden className={cn("block font-display font-semibold tracking-tight text-brand-gold underline-offset-4 group-hover:underline", hero ? "text-4xl sm:text-5xl" : "text-2xl sm:text-3xl")}>
          {format(shown)}
        </span>
        <span className="sr-only">{format(metric.now)}</span>
      </button>
      <Change metric={metric} format={format} />
      {metric.series.length > 1 ? <Sparkline values={metric.series} ring="ring-brand-indigo" className={cn("text-brand-gold", hero ? "h-10" : "h-7 opacity-80")} /> : null}
    </div>
  );
}

/** The band's shape while its numbers load. */
export function PulseSkeleton() {
  return (
    <div className="rounded-[2rem] bg-brand-indigo p-5 sm:p-7">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((at) => (
          <div key={at} className={cn("space-y-3 rounded-3xl bg-white/[0.04] p-4", at === 0 && "col-span-2 lg:col-span-1")}>
            <div className="h-3 w-20 rounded-full bg-white/10 motion-safe:animate-pulse" />
            <div className="h-8 w-28 rounded-xl bg-white/10 motion-safe:animate-pulse" />
            <div className="h-6 w-full rounded-lg bg-white/[0.06] motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Pulse: the period's headline numbers on the indigo band (Money in first for
 * owners, Bookings for the team; hero + grid on phones, one row on
 * computers), each with its change and trend line, best-ever badges, On pace
 * for (owners, this month) and the period in plain words. Every number opens
 * the list it counts. The team's test bookings are counted apart underneath.
 */
export function PulseBand({
  pulse,
  attention,
  money,
  onOpen,
  onGoal,
}: {
  pulse: PulseInsights;
  attention: readonly AttentionItem[];
  money: (paise: number) => string;
  onOpen: (list: RowsList) => void;
  onGoal: (paise: number | null) => Promise<void>;
}) {
  const { content } = useDashboard();
  const w = content.insights.command;
  const metrics = pulseMetrics(pulse);
  const sentences = pulseSummary(pulse, attention, { count, money });
  const bestDay = pulse.best.visitorsDay ? formatDayMonth(pulse.best.visitorsDay.day, "en") : null;
  return (
    <div className="space-y-2">
      <section aria-label={w.pulseLabel} className="relative overflow-hidden rounded-[2rem] bg-brand-indigo text-brand-ivory shadow-[0_30px_80px_-40px_rgb(var(--c-primary)/0.7)]">
        <Logo variant="mark" markClassName="text-brand-gold" className="pointer-events-none absolute -right-20 -top-24 size-80 opacity-[0.06] motion-safe:animate-logo-turn sm:size-96" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_0%_0%,rgb(246_172_11/0.14),transparent_60%)]" />
        <div className="relative p-4 sm:p-7">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:flex lg:gap-0 lg:divide-x lg:divide-white/10">
            {metrics.map((metric, at) => (
              <MetricTile key={metric.key} metric={metric} hero={at === 0} onOpen={onOpen} money={money} bestDay={bestDay} />
            ))}
          </div>
          {!pulse.exact ? <p className="mt-4 text-xs text-brand-lavender/80">{w.dailyTotals}</p> : null}
          {pulse.pace ? <PaceBar pace={pulse.pace} money={money} onOpen={onOpen} onGoal={onGoal} /> : null}
          {sentences.length > 0 ? (
            <p className="mt-5 max-w-3xl border-t border-white/10 pt-4 text-sm leading-relaxed text-brand-ivory/90 sm:text-base">
              {sentences.map((sentence) => fillTemplate(w.summary[sentence.key as keyof typeof w.summary], sentence.values)).join(" ")}
            </p>
          ) : null}
        </div>
      </section>
      {pulse.tests > 0 ? (
        <button
          type="button"
          onClick={() => onOpen("tests")}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <FlaskConical className="size-3.5" aria-hidden />
          {pulse.tests === 1 ? w.testsOne : fillTemplate(w.tests, { count: pulse.tests })}
        </button>
      ) : null}
    </div>
  );
}
