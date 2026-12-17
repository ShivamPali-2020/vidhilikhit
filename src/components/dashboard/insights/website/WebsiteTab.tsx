"use client";

import { Megaphone, RotateCw, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/common/Button";
import { loadSources, loadWebsiteExtras } from "@/lib/dashboard/insights-data";
import { compactCount } from "@/lib/insights/chart-theme";
import { bucketLabel, bucketsOf, type InsightsRange } from "@/lib/insights/periods";
import { rankCounts } from "@/lib/insights/view";
import { channelSlot, mergePages, seriesValues, tagName, visitorsOption, type OriginPath } from "@/lib/insights/website";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { SourcesInsights, WebsiteCampaign } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { useTabData, type TabCache } from "../kit/useTabData";
import { Panel } from "../../ui/controls";
import { BarList, Card, count, Facts } from "../charts";
import { type Drill } from "../command/DrillPanel";
import { Chart, useChartLook } from "../kit/Chart";
import { SegmentedBar, seriesBg, Shimmer } from "../kit/parts";
import { OriginBoard, useOriginName } from "./OriginBoard";
import { ToolsCard } from "./ToolsCard";

/** The last answer (kept on screen, dimmed, while the next loads): loading while its `key` isn't the one wanted. */
type Load = { key: string; status: "error" | "ready"; data: SourcesInsights | null };

type Open = (list: "visits" | "bookings", path: OriginPath, what: string) => void;

const DEVICES = ["mobile", "tablet", "desktop"] as const;
const LANGS = ["en", "hi", "mr"] as const;
const day = (date: string) => bucketLabel(date, "day");

/** Campaigns: where each came from, when it was seen, its visits and bookings (each opening its list) and money. */
function Campaigns({ data, money, onOpen }: { data: SourcesInsights; money: (paise: number) => string; onOpen: Open }) {
  const { content } = useDashboard();
  const w = content.insights.website;
  const c = w.campaigns;
  const name = useOriginName();
  const seen = (campaign: WebsiteCampaign) =>
    !campaign.firstDay || !campaign.lastDay
      ? c.notSeen
      : campaign.firstDay === campaign.lastDay
        ? fillTemplate(c.seenOne, { date: day(campaign.firstDay) })
        : fillTemplate(c.seen, { from: day(campaign.firstDay), to: day(campaign.lastDay) });
  return (
    <Card title={c.title} text={c.text} how={c.how}>
      {data.campaigns.length === 0 ? (
        <p className="mt-1 flex items-start gap-2 rounded-2xl bg-subtle/60 px-3.5 py-3 text-sm text-muted">
          <Megaphone className="mt-0.5 size-4 shrink-0" aria-hidden />
          {c.none}
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-border/70">
          {data.campaigns.map((campaign) => {
            const label = tagName(campaign.campaign);
            const path: OriginPath = { campaign: campaign.campaign };
            return (
              <li key={campaign.campaign} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-semibold text-fg">{label}</span>
                  {campaign.paise !== null && campaign.paise !== 0 ? <span className="shrink-0 font-display font-semibold tabular-nums text-fg">{money(campaign.paise)}</span> : null}
                </div>
                <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden className={cn("size-2 shrink-0 rounded-full", seriesBg(channelSlot(campaign.medium ?? "")))} />
                  <span className="truncate">{[campaign.source ? name("source", campaign.source) : null, seen(campaign)].filter(Boolean).join(" · ")}</span>
                </p>
                <p className="flex flex-wrap gap-x-4 text-sm">
                  {data.exact && campaign.visits > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpen("visits", path, label)}
                      className="rounded tabular-nums text-fg underline decoration-border decoration-dotted underline-offset-4 hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {campaign.visits === 1 ? w.visitsOne : fillTemplate(w.visits, { count: count(campaign.visits) })}
                    </button>
                  ) : (
                    <span className="tabular-nums text-fg">{campaign.visits === 1 ? w.visitsOne : fillTemplate(w.visits, { count: count(campaign.visits) })}</span>
                  )}
                  {campaign.bookings > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpen("bookings", path, label)}
                      className="rounded tabular-nums text-fg underline decoration-border decoration-dotted underline-offset-4 hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {campaign.bookings === 1 ? w.bookingsOne : fillTemplate(w.bookings, { count: count(campaign.bookings) })}
                    </button>
                  ) : (
                    <span className="tabular-nums text-muted">{fillTemplate(w.bookings, { count: 0 })}</span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Visitors over time, with the period before as a dotted ghost line. */
function VisitorsChart({ data, range }: { data: SourcesInsights; range: InsightsRange }) {
  const { content } = useDashboard();
  const w = content.insights.website;
  const look = useChartLook();
  const shape = useMemo(() => {
    const buckets = bucketsOf(range);
    const labels = buckets.map((bucket) => bucketLabel(bucket, range.unit));
    const now = seriesValues(data.series, buckets, "visitors");
    const earlier = bucketsOf({ from: range.prevFrom, to: range.prevTo, unit: range.unit });
    const beforeAll = seriesValues(data.seriesBefore, earlier, "visitors");
    const before = data.seriesBefore.length > 0 ? buckets.map((_, at) => (at < beforeAll.length ? beforeAll[at]! : null)) : null;
    return { labels, now, before };
  }, [data, range]);
  const empty = shape.now.every((value) => value === 0) && !shape.before?.some((value) => value);
  const option = useMemo(
    () => (empty ? null : visitorsOption(look.theme, shape.labels, shape.now, shape.before, { now: w.now, before: w.before, count })),
    [empty, look.theme, shape, w.now, w.before],
  );
  return (
    <Card title={w.seriesTitle} how={w.seriesHow}>
      <div className="mt-2 space-y-2">
        <Chart
          label={w.seriesTitle}
          option={option}
          className="h-52 sm:h-64"
          table={{
            head: [w.table.when, w.now, w.before],
            rows: shape.labels.map((label, at) => [label, count(shape.now[at] ?? 0), shape.before?.[at] === null || shape.before === null ? "" : count(shape.before[at]!)]),
          }}
        />
        {shape.before ? (
          <p className="flex items-center gap-2 text-xs text-muted">
            <span aria-hidden className="w-5 border-t-2 border-dotted border-muted" />
            {w.ghost}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

/**
 * Insights → Website: where visits came from (channel → source → campaign →
 * link) with what each brought (chats, bookings, money), campaigns, visitors
 * over time against the period before, the free tools (`ToolsCard`), pages,
 * devices, languages, cities and signed-in clients. One call per period (`insights_sources`), kept in the
 * page's cache until ⟳; every count opens its list in the side sheet.
 */
/** Reviews clients sent and on the website, and kundlis saved: its own small call (`insights_website_extras`). */
function ExtrasCard({ range, cache, attempt }: { range: InsightsRange; cache: TabCache; attempt: number }) {
  const { content } = useDashboard();
  const w = content.insights.website;
  const { data } = useTabData(`website-extras|${range.from}|${range.to}`, () => loadWebsiteExtras(range), cache, attempt);
  return (
    <Card title={w.extrasTitle} how={w.extrasHow}>
      {data ? (
        <Facts
          items={[
            { key: "received", label: w.reviewsReceived, value: count(data.reviews.received) },
            { key: "shown", label: w.reviewsShown, value: count(data.reviews.shown) },
            { key: "kundlis", label: w.kundlis, value: count(data.kundlis) },
          ]}
        />
      ) : (
        <Shimmer className="mt-2 h-24" />
      )}
    </Card>
  );
}

export function WebsiteTab({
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
  const { content } = useDashboard();
  const words = content.insights;
  const w = words.website;
  const [path, setPath] = useState<OriginPath>({});
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<Load>({ key: "", status: "ready", data: null });
  const key = `website|${range.from}|${range.to}`;

  useEffect(() => {
    let active = true;
    const kept = cache.current.get(key) as SourcesInsights | undefined;
    (kept ? Promise.resolve(kept) : loadSources(range)).then(
      (data) => {
        cache.current.set(key, data);
        if (active) setLoad({ key, status: "ready", data });
      },
      () => active && setLoad((previous) => ({ key, status: "error", data: previous.data })),
    );
    return () => {
      active = false;
    };
  }, [key, range, cache, attempt, retry]);

  const data = load.data;
  const loading = load.key !== key;
  const failed = !loading && load.status === "error";
  const again = () => {
    setLoad((previous) => ({ ...previous, key: "" }));
    setRetry((value) => value + 1);
  };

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
        <Shimmer className="h-[32rem]" />
        <div className="space-y-5">
          <Shimmer className="h-72" />
          <Shimmer className="h-36" />
        </div>
      </div>
    );
  }

  const open: Open = (list, at, what) =>
    onDrill({
      list,
      range: { from: range.from, to: range.to },
      origin: { list, medium: at.medium ?? null, source: at.source ?? null, campaign: at.campaign ?? null, content: at.content ?? null },
      title: fillTemplate(list === "visits" ? w.visitsTitle : w.bookingsTitle, { what }),
    });
  const pages = mergePages(data.pages);

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {data.since === null ? <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm text-fg">{w.notYet}</p> : null}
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
        <OriginBoard data={data} path={path} onPath={setPath} money={money} onOpen={open} />
        <div className="space-y-5">
          <Campaigns data={data} money={money} onOpen={open} />
          <Panel title={w.signedInTitle} text={w.signedInText}>
            {data.signedIn === null ? (
              <p className="mt-1 text-sm text-muted">{w.signedInOlder}</p>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary dark:text-brand-lavender">
                    <UsersRound className="size-5" aria-hidden />
                  </span>
                  <span className="font-display text-3xl font-semibold tabular-nums text-fg">{count(data.signedIn)}</span>
                </span>
                {data.signedIn > 0 ? (
                  <Button variant="secondary" className="h-9 px-4" onClick={() => onDrill({ list: "signedIn", range: { from: range.from, to: range.to } })}>
                    {w.signedInSee}
                  </Button>
                ) : null}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <VisitorsChart data={data} range={range} />

      <ToolsCard range={range} cache={cache} attempt={attempt} onDrill={onDrill} />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card title={w.pagesTitle} how={w.pagesHow}>
          <div className="mt-2">
            <BarList items={pages.map((page) => ({ key: page.key, label: page.key === "/" ? w.home : page.key === "other" ? words.other : page.key, value: page.views }))} format={compactCount} />
          </div>
        </Card>
        <Panel title={w.devicesTitle}>
          <div className="mt-3 space-y-6">
            <SegmentedBar label={w.devicesTitle} parts={DEVICES.map((device) => ({ key: device, label: words.devices[device], value: data.devices[device] ?? 0 }))} />
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{w.langsTitle}</p>
              <SegmentedBar label={w.langsTitle} parts={LANGS.map((lang) => ({ key: lang, label: words.langs[lang], value: data.langs[lang] ?? 0 }))} />
            </div>
          </div>
        </Panel>
        <Card title={w.citiesTitle} how={w.citiesHow}>
          <div className="mt-2">
            <BarList items={rankCounts(data.cities, 8).map((city) => ({ key: city.key, label: city.key === "other" ? words.other : city.key, value: city.count }))} />
          </div>
        </Card>
        <ExtrasCard range={range} cache={cache} attempt={attempt} />
      </div>

      <div className="space-y-1 rounded-3xl border border-dashed border-border px-5 py-4 text-xs leading-relaxed text-muted">
        {data.since ? <p className="font-medium text-fg">{fillTemplate(w.since, { date: formatLongDate(data.since, "en") })}</p> : null}
        <p>{w.privacy}</p>
      </div>
    </div>
  );
}
