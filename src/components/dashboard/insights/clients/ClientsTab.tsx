"use client";

import { ChevronRight, Crown, Sparkles, WalletCards } from "lucide-react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import { useMemo } from "react";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { clientsOption, clientsTakeaway, COHORT_MONTHS, cohortRows, cohortShade, STAGES } from "@/lib/insights/clients";
import { sourceName } from "@/lib/insights/client-visits";
import { bucketLabel, bucketsOf, type InsightsRange } from "@/lib/insights/periods";
import { percentOf, rankCounts } from "@/lib/insights/view";
import { seriesValues } from "@/lib/insights/website";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientList, ClientStage } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel } from "../../ui/controls";
import { BarList, Card, count, How, TrendChip } from "../charts";
import type { Drill } from "../command/DrillPanel";
import { Chart, useChartLook } from "../kit/Chart";
import { SegmentedBar, seriesBg, Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";

const monthName = (month: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}T00:00:00.000Z`));
const monthShort = (month: string) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${month}T00:00:00.000Z`));

const tile = "rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/**
 * Insights → Clients: where every client stands (New, Returning, Drifting,
 * Lapsed, with Loyal and On a plan across them), each opening its clients
 * with WhatsApp and email ready; new and returning over time against the
 * period before; where new clients came from; the come-back grid (each
 * month's new clients who booked again); top clients, coming back and
 * languages. One call per period (`insights_clients`), kept until ⟳. The
 * team's own emails aren't clients, and the team sees no money.
 */
export function ClientsTab({
  range,
  cache,
  attempt,
  money,
  onDrill,
}: {
  range: InsightsRange;
  cache: TabCache;
  attempt: number;
  money: (paise: number) => string;
  onDrill: (drill: Drill) => void;
}) {
  const { content, isOwner } = useDashboard();
  const words = content.insights;
  const c = words.clients;
  const look = useChartLook();
  const still = useReducedMotion();
  const { data, loading, failed, again } = useTabData(`clients|${range.from}|${range.to}`, () => loadInsights("clients", range), cache, attempt);
  const whole = { from: range.from, to: range.to };

  const shape = useMemo(() => {
    if (!data) return null;
    const buckets = bucketsOf(range);
    const labels = buckets.map((bucket) => bucketLabel(bucket, range.unit));
    const fresh = seriesValues(data.series, buckets, "new");
    const back = seriesValues(data.series, buckets, "returning");
    const rows = buckets.map((_, at) => ({ new: fresh[at]!, returning: back[at]! }));
    const earlier = seriesValues(data.seriesBefore, bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: range.unit }), "clients");
    const before = data.seriesBefore.length > 0 ? buckets.map((_, at) => (at < earlier.length ? earlier[at]! : null)) : null;
    const empty = rows.every((row) => row.new + row.returning === 0) && !before?.some((value) => value);
    const option = empty ? null : clientsOption(look.theme, labels, rows, before, { new: c.seriesNew, returning: c.seriesReturning, before: c.seriesBefore, format: count });
    return { labels, rows, before, option, cohorts: cohortRows(data.cohorts) };
  }, [data, range, look.theme, c]);

  if (!data || !shape) {
    if (failed) return <TabFailed full onRetry={again} />;
    return (
      <div role="status" aria-label={words.loading} className="space-y-5">
        <Shimmer className="h-72" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Shimmer className="h-80" />
          <Shimmer className="h-80" />
        </div>
      </div>
    );
  }

  const open = (list: ClientList, title: string, month?: string) => onDrill({ list: "clients", clients: { list, month }, range: whole, title });
  const stageTitle = (stage: ClientStage) => c.list.titles[stage];
  const total = STAGES.reduce((sum, stage) => sum + data.stages.now[stage.key], 0);
  const takeaway = clientsTakeaway(data, monthName);
  const origin = (key: string) => c.origins[key as keyof typeof c.origins] ?? sourceName(key, { direct: words.direct, other: words.other, unknown: words.unknown });
  const repeat = percentOf(data.repeatClients, data.everClients);

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {failed ? <TabFailed onRetry={again} /> : null}

      <Panel title={c.title} text={c.text}>
        <div className="mt-2 space-y-4">
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STAGES.map((stage, at) => {
              const now = data.stages.now[stage.key];
              const act = stage.key === "drifting" && now > 0;
              return (
                <m.li key={stage.key} initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: at * 0.05 }}>
                  <button
                    type="button"
                    onClick={() => open(stage.key, stageTitle(stage.key))}
                    className={cn(
                      tile,
                      "group flex h-full w-full flex-col gap-1 border bg-subtle/50 p-4 text-left transition-colors hover:bg-subtle",
                      act ? "border-accent/70" : "border-transparent",
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-fg">
                      <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(stage.slot))} />
                      {c.stages[stage.key]}
                      {act ? <span className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">{c.actOn}</span> : null}
                    </span>
                    <span className="flex items-baseline gap-2">
                      <span className="font-display text-3xl font-semibold tabular-nums text-fg">{count(now)}</span>
                      <TrendChip now={now} before={data.stages.before[stage.key]} upIsGood={stage.upIsGood} />
                    </span>
                    <span className="flex items-center justify-between gap-2 text-xs text-muted">
                      {c.stageText[stage.key]}
                      <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </button>
                </m.li>
              );
            })}
          </ul>

          {total > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs tabular-nums text-muted">{fillTemplate(c.total, { count: count(total) })}</p>
              <SegmentedBar label={c.title} parts={STAGES.map((stage) => ({ key: stage.key, label: c.stages[stage.key], value: data.stages.now[stage.key], slot: stage.slot }))} />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: "loyal" as const, icon: Crown, label: c.loyal, value: data.badges.loyal },
              { key: "onPlan" as const, icon: WalletCards, label: c.onPlan, value: data.badges.onPlan },
            ].map((badge) => (
              <button
                key={badge.key}
                type="button"
                onClick={() => open(badge.key, c.list.titles[badge.key])}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-border px-3.5 text-sm text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <badge.icon className="size-4 text-accent-ink" aria-hidden />
                {badge.label}
                <span className="font-semibold tabular-nums">{count(badge.value)}</span>
              </button>
            ))}
          </div>

          <Takeaway text={takeaway ? fillTemplate(c.takeaway[takeaway.key as keyof typeof c.takeaway], takeaway.values) : null} />
          <How text={`${c.stagesHow} ${c.badgesHow}`} />
        </div>
      </Panel>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title={c.seriesTitle} how={c.seriesHow}>
          <div className="mt-2 space-y-3">
            <Chart
              label={c.seriesTitle}
              option={shape.option}
              empty={words.nothing}
              className="h-52 sm:h-64"
              table={{
                head: [c.when, c.seriesNew, c.seriesReturning, c.seriesBefore],
                rows: shape.labels.map((label, at) => [label, count(shape.rows[at]!.new), count(shape.rows[at]!.returning), shape.before?.[at] == null ? "" : count(shape.before[at]!)]),
              }}
            />
            {shape.option ? (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(1))} />
                  {c.seriesNew}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-2.5 rounded-sm", seriesBg(0))} />
                  {c.seriesReturning}
                </span>
                {shape.before ? (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="w-5 border-t-2 border-dotted border-muted" />
                    {c.ghost}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title={c.originsTitle} how={c.originsHow}>
            <BarList items={data.origins.map((item) => ({ key: item.key, label: origin(item.key), value: item.count }))} empty={words.nothing} />
          </Card>
          <Card title={c.repeat}>
            <dl className="grid grid-cols-2 gap-3">
              {[
                { key: "repeat", label: c.repeat, value: fillTemplate(c.repeatValue, { percent: repeat }), sub: fillTemplate(c.repeatText, { repeat: count(data.repeatClients), ever: count(data.everClients) }) },
                { key: "days", label: c.days, value: data.daysToReturn === null ? "–" : fillTemplate(c.daysValue, { days: data.daysToReturn }) },
                { key: "signups", label: c.signups, value: count(data.signups) },
                { key: "added", label: c.added, value: count(data.added) },
              ].map((fact) => (
                <div key={fact.key} className="rounded-2xl bg-subtle/60 px-3 py-2.5">
                  <dt className="text-xs text-muted">{fact.label}</dt>
                  <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{fact.value}</dd>
                  {fact.sub ? <dd className="text-[11px] tabular-nums text-muted">{fact.sub}</dd> : null}
                </div>
              ))}
            </dl>
            <How text={`${c.repeatHow} ${c.daysHow} ${c.signupsHow} ${c.addedHow}`} className="mt-4" />
          </Card>
        </div>
      </div>

      <Card title={c.cohortTitle} text={c.cohortText} how={c.cohortHow}>
        {shape.cohorts.every((row) => row.clients === 0) ? (
          <p className="mt-2 text-sm text-muted">{c.cohortNone}</p>
        ) : (
          <div className="-mx-1 mt-3 overflow-x-auto px-1 pb-1">
            <table className="w-full min-w-[34rem] border-separate border-spacing-1 text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="px-2 py-1 text-left font-medium">
                    {c.cohortMonth}
                  </th>
                  <th scope="col" className="px-2 py-1 text-right font-medium">
                    {c.cohortClients}
                  </th>
                  {COHORT_MONTHS.map((months) => (
                    <th key={months} scope="col" className="px-2 py-1 text-center font-medium">
                      {fillTemplate(c.cohortAfter, { months })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shape.cohorts.map((row) => (
                  <tr key={row.month}>
                    <th scope="row" className="whitespace-nowrap px-2 py-1 text-left font-medium text-fg">
                      {row.clients > 0 ? (
                        <button
                          type="button"
                          onClick={() => open("cohort", fillTemplate(c.cohortListTitle, { month: monthName(row.month) }), row.month)}
                          className="inline-flex items-center gap-1 rounded underline-offset-4 hover:text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          {monthShort(row.month)}
                          <ChevronRight className="size-3.5 text-muted" aria-hidden />
                        </button>
                      ) : (
                        <span className="text-muted">{monthShort(row.month)}</span>
                      )}
                    </th>
                    <td className="px-2 py-1 text-right tabular-nums text-muted">{count(row.clients)}</td>
                    {row.cells.map((cell) => {
                      if (row.clients === 0) return <td key={cell.months} className="h-9 rounded-lg" />;
                      if (cell.percent === null) {
                        return (
                          <td key={cell.months} className="h-9 rounded-lg border border-dashed border-border text-center text-[11px] text-muted">
                            <span className="sr-only">{c.cohortNotYet}</span>
                          </td>
                        );
                      }
                      const shade = cohortShade(look.theme, cell.percent);
                      return (
                        <td
                          key={cell.months}
                          title={fillTemplate(c.cohortCell, { month: monthName(row.month), back: count(cell.back ?? 0), clients: count(row.clients), months: cell.months, percent: cell.percent })}
                          className={cn("h-9 rounded-lg text-center text-xs font-semibold tabular-nums", shade.ink === "light" ? "text-white" : "text-brand-indigo")}
                          style={{ backgroundColor: shade.background }}
                        >
                          {cell.percent}%
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card title={c.topTitle} how={isOwner ? c.topHowOwner : c.topHowTeam}>
          {data.top.length === 0 ? (
            <p className="text-sm text-muted">{words.nothing}</p>
          ) : (
            <ol className="divide-y divide-border/70">
              {data.top.map((client, at) => (
                <li key={client.email} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold", at === 0 ? "bg-accent/20 text-accent-ink" : "bg-subtle text-muted")}>
                    {at === 0 ? <Sparkles className="size-3.5" aria-hidden /> : at + 1}
                  </span>
                  <Link
                    href={`/dashboard/client/?email=${encodeURIComponent(client.email)}`}
                    className="min-w-0 flex-1 truncate font-medium text-fg underline-offset-4 hover:text-accent-ink hover:underline"
                  >
                    {client.name || client.email}
                  </Link>
                  <span className="shrink-0 tabular-nums text-muted">{fillTemplate(c.topSessions, { count: client.sessions })}</span>
                  {client.paise !== null ? <span className="shrink-0 font-semibold tabular-nums text-fg">{money(client.paise)}</span> : null}
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title={c.langsTitle} how={c.langsHow}>
          <BarList items={rankCounts(data.langs).map((item) => ({ key: item.key, label: words.langs[item.key as keyof typeof words.langs] ?? item.key, value: item.count }))} empty={words.nothing} />
        </Card>
      </div>
    </div>
  );
}
