"use client";

import { m, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { compactCount } from "@/lib/insights/chart-theme";
import { trendOption } from "@/lib/insights/chart-options";
import { busiestSlot, consultationsTakeaway, consultationViews, yearOption, type YearMetric } from "@/lib/insights/consultations";
import { bucketLabel, bucketsOf, istStart, type InsightsRange } from "@/lib/insights/periods";
import { hourLabel } from "@/lib/insights/view";
import { seriesValues } from "@/lib/insights/website";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BookingWay, ConsultationsInsights } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel, Segmented } from "../../ui/controls";
import { Card, count, Facts, Heatmap, How, TrendChip } from "../charts";
import { type Drill } from "../command/DrillPanel";
import { Chart, useChartLook, type ChartPick } from "../kit/Chart";
import { SegmentedBar, Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";

type Money = (paise: number) => string;

const DAY_MS = 86_400_000;
/** How bookings were made, in a fixed order, each with its fixed series colour. */
const WAYS: readonly { key: BookingWay; slot: number }[] = [
  { key: "website", slot: 0 },
  { key: "whatsapp", slot: 3 },
  { key: "team", slot: 4 },
  { key: "credit", slot: 1 },
  { key: "free", slot: 6 },
];

const plusDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
const dayRange = (day: string) => ({ from: new Date(istStart(day)).toISOString(), to: new Date(istStart(day) + DAY_MS).toISOString() });

/** Year at a glance: the last 365 days as a calendar, shaded by bookings (or money, for owners); a day opens its bookings. */
function YearAtAGlance({ data, money, onDay }: { data: ConsultationsInsights; money: Money; onDay: (day: string) => void }) {
  const { content } = useDashboard();
  const w = content.insights.consultations;
  const look = useChartLook();
  const [metric, setMetric] = useState<YearMetric>("bookings");
  const shown = data.owner ? metric : "bookings";
  const to = plusDays(data.yearFrom, 364);
  const option = useMemo(
    () =>
      data.year.length === 0
        ? null
        : yearOption(look.theme, data.year, { from: data.yearFrom, to }, shown, {
            title: (day) => formatLongDate(day, "en"),
            bookings: (value) => (value === 1 ? w.bookingsOne : fillTemplate(w.bookings, { count: count(value) })),
            money,
            days: w.calendarDays,
            months: w.months,
          }),
    [data, to, shown, look.theme, w, money],
  );
  return (
    <Panel
      title={w.yearTitle}
      text={w.yearText}
      actions={
        data.owner ? (
          <Segmented label={w.yearMetric} value={metric} onChange={setMetric} options={[{ value: "bookings", label: w.yearBookings }, { value: "money", label: w.yearMoney }]} />
        ) : null
      }
    >
      <div className="mt-2 space-y-3">
        <div className="-mx-2 overflow-x-auto px-2 pb-1">
          <div className="min-w-[46rem]">
            <Chart
              label={w.yearTitle}
              option={option}
              empty={w.empty}
              className="h-40"
              onPick={(pick: ChartPick) => {
                const day = data.year[pick.dataIndex]?.day;
                if (day) onDay(day);
              }}
              table={{
                head: [w.table.day, w.yearBookings, ...(data.owner ? [w.yearMoney] : [])],
                rows: data.year.map((day) => [formatLongDate(day.day, "en"), count(day.bookings), ...(data.owner ? [money(day.paise ?? 0)] : [])]),
              }}
            />
          </div>
        </div>
        <How text={w.yearHow} />
      </div>
    </Panel>
  );
}

/**
 * Insights → Consultations: each consultation's bookings, sessions and what
 * it really earns (owners), how bookings were made, timing, bookings over
 * time against the period before, Year at a glance and the busiest days and
 * hours. One call per period (`insights_consultations`), kept in the page's
 * cache until ⟳.
 */
export function ConsultationsTab({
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
  const w = words.consultations;
  const look = useChartLook();
  const still = useReducedMotion();
  const { data, loading, failed, again } = useTabData(`consultations|${range.from}|${range.to}`, () => loadInsights("consultations", range), cache, attempt);

  const trend = useMemo(() => {
    if (!data) return null;
    const buckets = bucketsOf(range);
    const now = seriesValues(data.series, buckets, "bookings");
    const earlier = seriesValues(data.seriesBefore, bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: range.unit }), "bookings");
    const before = data.seriesBefore.length > 0 ? buckets.map((_, at) => (at < earlier.length ? earlier[at]! : null)) : null;
    const labels = buckets.map((bucket) => bucketLabel(bucket, range.unit));
    const empty = now.every((value) => value === 0) && !before?.some((value) => value);
    return {
      labels,
      now,
      before,
      option: empty ? null : trendOption(look.theme, labels, now, before, { now: w.now, before: w.before, format: count }, { axis: compactCount }),
    };
  }, [data, range, look.theme, w.now, w.before]);

  if (!data || !trend) {
    if (failed) return <TabFailed full onRetry={again} />;
    return (
      <div role="status" aria-label={words.loading} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Shimmer className="h-[28rem]" />
        <div className="space-y-5">
          <Shimmer className="h-48" />
          <Shimmer className="h-40" />
        </div>
      </div>
    );
  }

  const name = (slug: string) => serviceNames[slug] ?? slug;
  const views = consultationViews(data.services);
  const most = Math.max(1, ...views.map((view) => Math.max(view.bookings, view.sessions)));
  const takeaway = consultationsTakeaway(views, name, money);
  const busiest = busiestSlot(data.heat);
  const dayNames = words.bookings.days;
  const whole = { from: range.from, to: range.to };

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {failed ? <TabFailed onRetry={again} /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title={w.title} text={w.text}>
          <div className="mt-2 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <button
                  type="button"
                  onClick={() => onDrill({ list: "bookings", range: whole })}
                  className="rounded font-display text-3xl font-semibold tabular-nums text-fg underline decoration-border decoration-dotted underline-offset-8 hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-4xl"
                >
                  {data.total === 1 ? w.bookingsOne : fillTemplate(w.bookings, { count: count(data.total) })}
                </button>
                <div className="mt-1">
                  <TrendChip now={data.total} before={data.before} upIsGood />
                </div>
              </div>
              {data.held > 0 ? (
                <Button variant="secondary" className="h-9 px-4" onClick={() => onDrill({ list: "sessions", range: whole })}>
                  {w.seeHeld} · {count(data.held)}
                </Button>
              ) : null}
            </div>

            {views.length === 0 ? (
              <p className="rounded-2xl bg-subtle/60 px-4 py-10 text-center text-sm text-muted">{w.empty}</p>
            ) : (
              <ul className="space-y-2.5">
                {views.map((view, at) => {
                  const facts = [
                    view.free > 0 ? fillTemplate(w.free, { count: count(view.free) }) : null,
                    view.credit > 0 ? fillTemplate(w.credit, { count: count(view.credit) }) : null,
                    view.sessions > 0 ? (view.sessions === 1 ? w.sessionsOne : fillTemplate(w.sessions, { count: count(view.sessions) })) : null,
                    view.average !== null ? fillTemplate(w.average, { money: money(view.average) }) : null,
                  ].filter(Boolean);
                  return (
                    <li key={view.slug} className="rounded-2xl border border-border/70 p-3 sm:p-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="min-w-0 flex-1 truncate font-semibold text-fg">
                          {name(view.slug)}
                          {view.combo ? <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent-ink">{w.combo}</span> : null}
                        </span>
                        {view.paise !== null && view.paise !== 0 ? (
                          <span className="shrink-0 font-display font-semibold tabular-nums text-fg">{fillTemplate(w.earned, { money: money(view.paise) })}</span>
                        ) : null}
                      </div>
                      <div aria-hidden className="mt-2.5 h-2 rounded-full bg-subtle">
                        <m.div
                          className="h-full origin-left rounded-full bg-chart-1"
                          style={{ width: `${view.bookings ? Math.max((view.bookings / most) * 100, 2) : 0}%` }}
                          initial={still ? false : { scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.55, delay: at * 0.05, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        <span className="tabular-nums text-fg">{view.bookings === 1 ? w.bookingsOne : fillTemplate(w.bookings, { count: count(view.bookings) })}</span>
                        {facts.map((fact) => (
                          <span key={fact} className="tabular-nums text-muted">
                            {fact}
                          </span>
                        ))}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            <Takeaway text={takeaway ? fillTemplate(w.takeaway[takeaway.key as keyof typeof w.takeaway], takeaway.values) : null} />
            <How text={w.how} />
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title={w.waysTitle}>
            <div className="mt-3">
              <SegmentedBar label={w.waysTitle} parts={WAYS.map((way) => ({ key: way.key, label: w.ways[way.key], value: data.ways[way.key], slot: way.slot }))} />
            </div>
          </Panel>
          <Card title={w.factsTitle} how={w.factsHow}>
            <div className="mt-2">
              <Facts
                items={[
                  { key: "ahead", label: w.ahead, value: data.leadDays === null ? "–" : fillTemplate(w.aheadValue, { days: data.leadDays }) },
                  { key: "confirm", label: w.toConfirm, value: data.waitHours === null ? "–" : fillTemplate(w.toConfirmValue, { hours: data.waitHours }) },
                  { key: "rescheduled", label: w.rescheduled, value: count(data.rescheduled) },
                ]}
              />
            </div>
          </Card>
        </div>
      </div>

      <Card title={w.seriesTitle} how={w.seriesHow}>
        <div className="mt-2 space-y-2">
          <Chart
            label={w.seriesTitle}
            option={trend.option}
            className="h-52 sm:h-64"
            table={{
              head: [words.revenue.table.when, w.now, w.before],
              rows: trend.labels.map((label, at) => [label, count(trend.now[at] ?? 0), trend.before?.[at] == null ? "" : count(trend.before[at]!)]),
            }}
          />
          {trend.option && trend.before ? (
            <p className="flex items-center gap-2 text-xs text-muted">
              <span aria-hidden className="w-5 border-t-2 border-dotted border-muted" />
              {w.ghost}
            </p>
          ) : null}
        </div>
      </Card>

      <YearAtAGlance
        data={data}
        money={money}
        onDay={(day) => onDrill({ list: "bookings", range: dayRange(day), title: fillTemplate(w.yearDayTitle, { date: formatLongDate(day, "en") }) })}
      />

      <Panel title={w.busyTitle} text={w.busyText}>
        <div className="mt-3 space-y-3">
          <Heatmap cells={data.heat} />
          {busiest ? (
            <Takeaway text={fillTemplate(w.busiest, { day: dayNames[String(busiest.day) as keyof typeof dayNames], hour: hourLabel(busiest.hour) })} />
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
