"use client";

import { m, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { trendOption } from "@/lib/insights/chart-options";
import { compactMoney } from "@/lib/insights/chart-theme";
import { bucketLabel, bucketsOf, istStart, type InsightsRange } from "@/lib/insights/periods";
import { bucketParts, dailyOption, netOf, PART_SLOTS, PARTS, raceStatus, revenueTakeaway, runningNet, waterfallSteps } from "@/lib/insights/revenue";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { RevenueInsights } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel, Segmented } from "../../ui/controls";
import { BarList, Card, count, How, TrendChip } from "../charts";
import { type Drill } from "../command/DrillPanel";
import { Chart, useChartLook, type ChartPick } from "../kit/Chart";
import { seriesBg, Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";

type View = "race" | "daily";
type Money = (paise: number) => string;

/** From full price to net: each step a bar starting where the one above left off (offers, gateways' offers and refunds in rose), net in gold. */
function Waterfall({ data, money }: { data: RevenueInsights; money: Money }) {
  const { content } = useDashboard();
  const w = content.insights.revenue.waterfall;
  const still = useReducedMotion();
  const steps = waterfallSteps(data.waterfall);
  return (
    <Card title={w.title} text={w.text} how={w.how}>
      {steps === null ? (
        <p className="mt-1 text-sm text-muted">{content.insights.revenue.empty}</p>
      ) : (
        <ol className="mt-2 space-y-3.5">
          {steps.map((step, at) => (
            <li key={step.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={cn(step.total ? "font-semibold text-fg" : "text-fg/85")}>{w[step.key]}</span>
                <span className={cn("shrink-0 tabular-nums", step.total ? "font-display text-base font-semibold text-fg" : "text-rose-700 dark:text-rose-300")}>
                  {step.total ? money(step.value) : `−${money(-step.value)}`}
                </span>
              </div>
              <div className="relative mt-1.5 h-3 rounded-full bg-subtle">
                <m.span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-0 origin-left rounded-full",
                    step.key === "net" ? "bg-accent" : step.total ? "bg-chart-1" : "bg-rose-500/80",
                  )}
                  style={{ left: `${step.start}%`, width: `${Math.max(step.width, 1)}%` }}
                  initial={still ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.5, delay: at * 0.12, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/**
 * Insights → Revenue (owners): money in for the period as a race against the
 * period before (or each day's money in parts, refunds below), the waterfall
 * from full price to net, and money by consultation, gateway, method and
 * offer, and refunds by reason. One call per period (`insights_revenue`),
 * kept in the page's cache until ⟳.
 */
export function RevenueTab({
  range,
  serviceNames,
  cache,
  attempt,
  money,
  onDrill,
}: {
  range: InsightsRange;
  serviceNames: Record<string, string>;
  cache: TabCache;
  attempt: number;
  money: Money;
  onDrill: (drill: Drill) => void;
}) {
  const { content } = useDashboard();
  const words = content.insights;
  const w = words.revenue;
  const look = useChartLook();
  const [view, setView] = useState<View>("race");
  const { data, loading, failed, again } = useTabData(`revenue|${range.from}|${range.to}`, () => loadInsights("revenue", range), cache, attempt);

  const shape = useMemo(() => {
    if (!data) return null;
    const dayList = bucketsOf({ from: range.from, to: range.to, unit: "day" });
    const beforeList = bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: "day" });
    const raceNow = runningNet(data.days, dayList);
    const raceBefore = data.daysBefore.length > 0 ? runningNet(data.daysBefore, beforeList) : null;
    const buckets = bucketsOf(range);
    const rows = bucketParts(data.days, buckets, range.unit);
    const earlier = bucketParts(data.daysBefore, bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: range.unit }), range.unit);
    const beforeNet = data.daysBefore.length > 0 ? buckets.map((_, at) => (at < earlier.length ? netOf(earlier[at]!) : null)) : null;
    return {
      dayLabels: dayList.map((day) => bucketLabel(day, "day")),
      raceNow,
      raceBefore: raceBefore ? dayList.map((_, at) => (at < raceBefore.length ? raceBefore[at]! : null)) : null,
      status: raceStatus(raceNow, raceBefore),
      buckets,
      labels: buckets.map((bucket) => bucketLabel(bucket, range.unit)),
      rows,
      beforeNet,
    };
  }, [data, range]);

  const option = useMemo(() => {
    if (!shape || !data || (data.days.length === 0 && data.daysBefore.length === 0)) return null;
    if (view === "race") {
      return trendOption(look.theme, shape.dayLabels, shape.raceNow, shape.raceBefore, { now: w.now, before: w.before, format: money }, { color: look.theme.series[PART_SLOTS.plans], axis: compactMoney });
    }
    return dailyOption(look.theme, shape.labels, shape.rows, shape.beforeNet, { ...w.parts, before: w.before, money });
  }, [shape, data, view, look.theme, w, money]);

  if (!data || !shape) {
    if (failed) return <TabFailed full onRetry={again} />;
    return (
      <div role="status" aria-label={words.loading} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Shimmer className="h-[28rem]" />
        <Shimmer className="h-80" />
      </div>
    );
  }

  const openMoney = (from: string, to: string, title?: string) => onDrill({ list: "money", range: { from, to }, title });
  /** A day bar tapped: its day, week or month (inside the period). */
  const pickBucket = (pick: ChartPick) => {
    if (view !== "daily") return;
    const bucket = shape.buckets[pick.dataIndex];
    if (!bucket) return;
    const next = shape.buckets[pick.dataIndex + 1];
    const from = new Date(Math.max(istStart(bucket), Date.parse(range.from))).toISOString();
    const to = next ? new Date(Math.min(istStart(next), Date.parse(range.to))).toISOString() : range.to;
    openMoney(from, to, shape.labels[pick.dataIndex]);
  };
  const takeaway = revenueTakeaway(shape.status, money);
  const name = (slug: string) => serviceNames[slug] ?? slug;

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {failed ? <TabFailed onRetry={again} /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title={w.title} text={w.text} actions={<Segmented label={w.views.label} value={view} onChange={setView} options={[{ value: "race", label: w.views.race }, { value: "daily", label: w.views.daily }]} />}>
          <div className="mt-2 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-display text-3xl font-semibold tabular-nums text-fg sm:text-4xl">{money(data.now.net)}</p>
                <div className="mt-1">
                  <TrendChip now={data.now.net} before={data.before.net} upIsGood money={money} />
                </div>
              </div>
              <Button variant="secondary" className="h-9 px-4" onClick={() => openMoney(range.from, range.to)}>
                {w.seeAll}
              </Button>
            </div>

            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PARTS.map((part) => (
                <li key={part} className="rounded-2xl bg-subtle/60 px-3 py-2">
                  <span className="flex items-center gap-1.5 text-xs text-muted">
                    <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(PART_SLOTS[part]))} />
                    {w.parts[part]}
                  </span>
                  <span className={cn("mt-0.5 block font-semibold tabular-nums", part === "refunds" && data.now.refunds > 0 ? "text-rose-700 dark:text-rose-300" : "text-fg")}>
                    {part === "refunds" && data.now.refunds > 0 ? `−${money(data.now.refunds)}` : money(data.now[part])}
                  </span>
                </li>
              ))}
            </ul>

            <Chart
              label={view === "race" ? w.views.race : w.views.daily}
              option={option}
              empty={w.empty}
              className="h-60 sm:h-72"
              onPick={pickBucket}
              table={
                view === "race"
                  ? {
                      head: [w.table.when, w.now, w.before],
                      rows: shape.dayLabels.map((label, at) => [label, money(shape.raceNow[at] ?? 0), shape.raceBefore?.[at] == null ? "" : money(shape.raceBefore[at]!)]),
                    }
                  : {
                      head: [w.table.when, ...PARTS.map((part) => w.parts[part]), w.table.net],
                      rows: shape.rows.map((row, at) => [shape.labels[at] ?? row.day, ...PARTS.map((part) => money(row[part])), money(netOf(row))]),
                    }
              }
            />
            {option && (view === "race" ? shape.raceBefore : shape.beforeNet) ? (
              <p className="flex items-center gap-2 text-xs text-muted">
                <span aria-hidden className="w-5 border-t-2 border-dotted border-muted" />
                {w.ghost}
              </p>
            ) : null}
            <Takeaway text={takeaway ? fillTemplate(w.takeaway[takeaway.key as keyof typeof w.takeaway], takeaway.values) : null} />
            <How text={view === "race" ? w.how.race : w.how.daily} />
          </div>
        </Panel>

        <Waterfall data={data} money={money} />
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card title={w.servicesTitle} how={w.servicesHow}>
          <div className="mt-2">
            <BarList
              format={money}
              empty={w.empty}
              items={data.services.map((service) => ({
                key: service.key,
                label: name(service.key),
                value: Math.max(service.paise, 0),
                note: [service.count === 1 ? w.paymentsOne : fillTemplate(w.payments, { count: count(service.count) }), service.refunds > 0 ? fillTemplate(w.refunded, { money: money(service.refunds) }) : null]
                  .filter(Boolean)
                  .join(" · "),
              }))}
            />
          </div>
        </Card>
        <Card title={w.methodsTitle} how={w.methodsHow}>
          <div className="mt-2 space-y-5">
            <BarList format={money} empty={w.empty} items={data.methods.map((method) => ({ key: method.key, label: w.methods[method.key] ?? method.key, value: method.paise }))} />
            {data.gateways.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{w.gatewaysTitle}</p>
                <BarList format={money} items={data.gateways.map((gateway) => ({ key: gateway.key, label: w.gateways[gateway.key] ?? gateway.key, value: gateway.paise }))} />
              </div>
            ) : null}
          </div>
        </Card>
        <Card title={w.offersTitle} text={w.offersText}>
          <div className="mt-2">
            <BarList
              format={money}
              empty={w.noOffers}
              items={data.offers.map((offer) => ({
                key: offer.key,
                label: offer.key,
                value: offer.paise,
                note: fillTemplate(offer.count === 1 ? w.offerLineOne : w.offerLine, { count: count(offer.count), discount: money(offer.discount) }),
              }))}
            />
          </div>
        </Card>
        <Card title={w.refundsTitle}>
          <div className="mt-2">
            <BarList
              format={money}
              empty={w.noRefunds}
              items={data.refundReasons.map((reason) => ({
                key: reason.key,
                label: w.reasons[reason.key] ?? reason.key,
                value: reason.paise,
                note: reason.count === 1 ? w.refundLineOne : fillTemplate(w.refundLine, { count: count(reason.count) }),
              }))}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
