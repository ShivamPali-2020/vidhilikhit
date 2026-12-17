"use client";

import { ChevronRight } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { failureRate, gatewayRows, KINDS, methodRows, OUTCOMES, paymentsTakeaway, problemsOption, type RateRow } from "@/lib/insights/payments";
import { bucketLabel, bucketsOf, type InsightsRange } from "@/lib/insights/periods";
import { seriesValues } from "@/lib/insights/website";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, PaymentOutcome } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel } from "../../ui/controls";
import { BarList, Card, count, How, TrendChip } from "../charts";
import { Chart, useChartLook } from "../kit/Chart";
import { SegmentedBar, seriesBg, Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";
import { ProblemList, type ProblemFilter } from "./ProblemList";

/** Failed red and went through green: the rate bars' fixed series colours. */
const FAILED_SLOT = 7;
const PAID_SLOT = 3;
/** Tries before paying: first try green, second gold, third or later red. */
const TRIES = [
  { key: "one", slot: 3 },
  { key: "two", slot: 1 },
  { key: "more", slot: 7 },
] as const;

const percent = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 1 });

/** Gateways or methods, each with its own failure rate: a bar of failed against went through, and the counts under it. */
function RateList({ rows, name }: { rows: readonly RateRow[]; name: (key: string) => string }) {
  const { content } = useDashboard();
  const p = content.insights.payments;
  const still = useReducedMotion();
  if (rows.length === 0) return <p className="text-sm text-muted">{content.insights.nothing}</p>;
  return (
    <div className="mt-2 space-y-3">
      <p className="flex gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(FAILED_SLOT))} />
          {p.barFailed}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(PAID_SLOT))} />
          {p.barPaid}
        </span>
      </p>
      <ul className="space-y-3.5">
        {rows.map((row, at) => {
          const tries = row.failed + row.paid;
          const extra = [
            row.dropped > 0 ? fillTemplate(p.rowDropped, { count: count(row.dropped) }) : null,
            row.notOpened > 0 ? fillTemplate(p.rowNotOpened, { count: count(row.notOpened) }) : null,
          ].filter(Boolean);
          return (
            <li key={row.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-fg">{name(row.key)}</span>
                <span className="shrink-0 font-semibold tabular-nums text-fg">{row.rate === null ? "–" : fillTemplate(p.rowRate, { percent: percent(row.rate) })}</span>
              </div>
              {tries > 0 ? (
                <m.div
                  aria-hidden
                  className="mt-1.5 flex h-2 origin-left gap-0.5"
                  initial={still ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, delay: at * 0.05, ease: [0.22, 1, 0.36, 1] }}
                >
                  {row.failed > 0 ? <span className={cn("min-w-1 rounded-full", seriesBg(FAILED_SLOT))} style={{ flexGrow: row.failed, flexBasis: 0 }} /> : null}
                  {row.paid > 0 ? <span className={cn("min-w-1 rounded-full", seriesBg(PAID_SLOT))} style={{ flexGrow: row.paid, flexBasis: 0 }} /> : null}
                </m.div>
              ) : null}
              <p className="mt-1 text-xs tabular-nums text-muted">{[fillTemplate(p.rowCounts, { failed: count(row.failed), paid: count(row.paid) }), ...extra].join(" · ")}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Insights → Payments: the failure rate against the period before, the three
 * kinds of problem, problems over time (with the period before dotted), its
 * takeaway, whether people paid in the end (each outcome shows its people in
 * the list), tries before paying, each gateway's and method's own failure
 * rate, what went wrong, and who had trouble paying. One call per period
 * (`insights_payments`), kept in the page's cache until ⟳; the list pages
 * itself. The team's own tests aren't counted. `problem` (a pay alert's
 * booking or plan order) is found in the list, opened and highlighted.
 */
export function PaymentsTab({
  range,
  serviceNames,
  localNames,
  cache,
  attempt,
  problem = null,
}: {
  range: InsightsRange;
  serviceNames: Record<string, string>;
  localNames: Partial<Record<Locale, Record<string, string>>>;
  cache: TabCache;
  attempt: number;
  problem?: string | null;
}) {
  const { content } = useDashboard();
  const words = content.insights;
  const p = words.payments;
  const look = useChartLook();
  const [filter, setFilter] = useState<ProblemFilter>("all");
  const listRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { data, loading, failed, again } = useTabData(`payments|${range.from}|${range.to}`, () => loadInsights("payments", range), cache, attempt);

  const shape = useMemo(() => {
    if (!data) return null;
    const buckets = bucketsOf(range);
    const labels = buckets.map((bucket) => bucketLabel(bucket, range.unit));
    const errors = seriesValues(data.series, buckets, "errors");
    const dropped = seriesValues(data.series, buckets, "dropped");
    const notOpened = seriesValues(data.series, buckets, "notOpened");
    const rows = buckets.map((_, at) => ({ errors: errors[at]!, dropped: dropped[at]!, notOpened: notOpened[at]! }));
    const earlier = seriesValues(data.seriesBefore, bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: range.unit }), "problems");
    const before = data.seriesBefore.length > 0 ? buckets.map((_, at) => (at < earlier.length ? earlier[at]! : null)) : null;
    const empty = rows.every((row) => row.errors + row.dropped + row.notOpened === 0) && !before?.some((value) => value);
    const option = empty ? null : problemsOption(look.theme, labels, rows, before, { errors: p.errors, dropped: p.dropped, notOpened: p.notOpened, before: p.before, format: count });
    return { labels, rows, before, option };
  }, [data, range, look.theme, p]);

  if (!data || !shape) {
    if (failed) return <TabFailed full onRetry={again} />;
    return (
      <div role="status" aria-label={words.loading} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Shimmer className="h-[30rem]" />
        <div className="space-y-5">
          <Shimmer className="h-56" />
          <Shimmer className="h-36" />
        </div>
      </div>
    );
  }

  const gatewayName = (key: string) => p.gateways[key as keyof typeof p.gateways] ?? key;
  const methodName = (key: string) => p.methods[key as keyof typeof p.methods] ?? key;
  const categoryName = (key: string) => p.categories[key as keyof typeof p.categories] ?? key;
  const rate = failureRate(data.now.errors, data.now.paid);
  const rateBefore = failureRate(data.before.errors, data.before.paid);
  const takeaway = paymentsTakeaway(data, { gateway: gatewayName, category: categoryName });
  const people = OUTCOMES.reduce((sum, outcome) => sum + data.outcomes[outcome.key], 0);
  const paidCount = data.tries.one + data.tries.two + data.tries.more;

  const showPeople = (outcome: PaymentOutcome) => {
    setFilter(outcome);
    listRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {failed ? <TabFailed onRetry={again} /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title={p.title} text={p.text}>
          <div className="mt-2 space-y-4">
            <div>
              <p className="font-display text-3xl font-semibold tabular-nums text-fg sm:text-4xl">
                {rate === null ? p.rateNone : fillTemplate(p.rateLine, { percent: percent(rate) })}
              </p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted">
                {rate !== null ? <span>{fillTemplate(p.rateCounts, { failed: count(data.now.errors), paid: count(data.now.paid) })}</span> : null}
                {rateBefore !== null ? <span>{fillTemplate(p.rateBefore, { percent: percent(rateBefore) })}</span> : null}
              </p>
            </div>

            <ul className="grid gap-2 sm:grid-cols-3">
              {KINDS.map((kind) => (
                <li key={kind.key} className="rounded-2xl bg-subtle/60 px-3 py-2.5">
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(kind.slot))} />
                    {p[kind.key]}
                  </span>
                  <span className="mt-0.5 block font-display text-xl font-semibold tabular-nums text-fg">{count(data.now[kind.key])}</span>
                  <span className="mt-0.5 block">
                    <TrendChip now={data.now[kind.key]} before={data.before[kind.key]} upIsGood={false} />
                  </span>
                </li>
              ))}
            </ul>

            <Chart
              label={p.seriesTitle}
              option={shape.option}
              empty={p.none}
              className="h-52 sm:h-64"
              table={{
                head: [p.when, ...KINDS.map((kind) => p[kind.key]), p.before],
                rows: shape.labels.map((label, at) => [
                  label,
                  ...KINDS.map((kind) => count(shape.rows[at]![kind.key])),
                  shape.before?.[at] == null ? "" : count(shape.before[at]!),
                ]),
              }}
            />
            {shape.option ? (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                {KINDS.map((kind) => (
                  <span key={kind.key} className="inline-flex items-center gap-1.5">
                    <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(kind.slot))} />
                    {p[kind.key]}
                  </span>
                ))}
                {shape.before ? (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="w-5 border-t-2 border-dotted border-muted" />
                    {p.ghost}
                  </span>
                ) : null}
              </p>
            ) : null}
            <Takeaway text={takeaway ? fillTemplate(p.takeaway[takeaway.key as keyof typeof p.takeaway], takeaway.values) : null} />
            <How text={`${p.rateHow} ${p.how}`} />
          </div>
        </Panel>

        <div className="space-y-5">
          <Card title={p.outcomesTitle} how={p.outcomesHow}>
            <div className="mt-3 space-y-3">
              <SegmentedBar label={p.outcomesTitle} parts={OUTCOMES.map((outcome) => ({ key: outcome.key, label: p.outcomes[outcome.key], value: data.outcomes[outcome.key], slot: outcome.slot }))} />
              {people > 0 ? (
                <ul className="divide-y divide-border/70">
                  {OUTCOMES.filter((outcome) => data.outcomes[outcome.key] > 0).map((outcome) => (
                    <li key={outcome.key}>
                      <button
                        type="button"
                        onClick={() => showPeople(outcome.key)}
                        aria-label={`${p.outcomes[outcome.key]}: ${count(data.outcomes[outcome.key])}. ${p.showIn}`}
                        className="flex w-full items-center gap-2 rounded-lg py-2 text-left text-sm hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span aria-hidden className={cn("size-2.5 shrink-0 rounded-sm", seriesBg(outcome.slot))} />
                        <span className="min-w-0 flex-1 truncate">{p.outcomes[outcome.key]}</span>
                        {data.cameBack?.[outcome.key] ? (
                          <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-300">{fillTemplate(p.cameBackCount, { count: count(data.cameBack[outcome.key]) })}</span>
                        ) : null}
                        <span className="font-semibold tabular-nums">{count(data.outcomes[outcome.key])}</span>
                        <ChevronRight className="size-4 text-muted" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>
          <Card title={p.triesTitle} how={p.triesHow}>
            <div className="mt-3">
              {paidCount === 0 ? (
                <p className="text-sm text-muted">{words.nothing}</p>
              ) : (
                <SegmentedBar label={p.triesTitle} parts={TRIES.map((tries) => ({ key: tries.key, label: p.tries[tries.key], value: data.tries[tries.key], slot: tries.slot }))} />
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card title={p.gatewaysTitle} how={p.gatewaysHow}>
          <RateList rows={gatewayRows(data.gateways)} name={gatewayName} />
        </Card>
        <Card title={p.methodsTitle} how={p.methodsHow}>
          <RateList rows={methodRows(data.methods)} name={methodName} />
        </Card>
        <Card title={p.categoriesTitle} how={p.categoriesHow} className="md:col-span-2 xl:col-span-1">
          <BarList items={data.categories.map((item) => ({ key: item.key, label: categoryName(item.key), value: item.count }))} />
        </Card>
      </div>

      <ProblemList ref={listRef} range={range} filter={filter} onFilter={setFilter} older={data.older} serviceNames={serviceNames} localNames={localNames} highlight={problem} />
    </div>
  );
}
