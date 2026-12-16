"use client";

import { Archive, ArchiveRestore, ExternalLink, Info, MapPin, Pencil, RotateCw, Smartphone, Sparkles, UserPlus } from "lucide-react";
import { m } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { getPublicEnv } from "@/config/env";
import { DEFAULT_MARKETING_PERIOD, MARKETING_PERIODS } from "@/config/marketing.config";
import { archiveLink, loadLinkStory, loadMarketingOverview, loadOfferCodes } from "@/lib/dashboard/marketing-links-data";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { rankCounts } from "@/lib/insights/view";
import { agoText, occasionsOf, pageNameOf, placeOf, storyChart, storySteps } from "@/lib/marketing/cards";
import { linkUrl } from "@/lib/marketing/links";
import { cn } from "@/lib/utils/cn";
import type { LinkFeedItem, LinkStory, MarketingLink, MarketingPeriod } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { BarList, count, SeriesChart } from "../insights/charts";
import { Panel, PageHeader, Segmented } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { EditLinkSheet } from "./EditLinkSheet";
import { LinkActions } from "./parts";
import { PLATFORM_STYLE, PlatformMark } from "./platforms";

type Words = DashboardContent["marketing"];
type Load = { key: string; status: "error" } | { key: string; status: "ready"; story: LinkStory | null };
type PeriodKey = "d7" | "d30" | "d90" | "all";

const IST = "Asia/Kolkata";
const periodKey = (period: MarketingPeriod): PeriodKey => (period === null ? "all" : `d${period}`);

const STEP_TONE = {
  visits: "from-primary/80 to-primary",
  looked: "from-primary/60 to-primary/80",
  chats: "from-accent/80 to-accent",
  bookings: "from-emerald-500 to-emerald-600",
} as const;

/** What it brought, as a big funnel: each step as a share of visits, and how many stopped there. */
function StoryFunnel({ story, words }: { story: LinkStory; words: Words }) {
  const w = words.story;
  const steps = storySteps(story.totals);
  return (
    <div className="space-y-4">
      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li key={step.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-fg">{w.funnel[step.key]}</span>
              <span className="font-display text-xl font-semibold tabular-nums text-fg">{count(step.value)}</span>
            </div>
            <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-subtle">
              <m.div
                className={cn("h-full rounded-full bg-gradient-to-r", STEP_TONE[step.key])}
                initial={{ width: 0 }}
                animate={{ width: `${step.width}%` }}
                transition={{ duration: 0.8, ease: EASE_OUT_SOFT, delay: index * 0.12 }}
              />
            </div>
            {step.left > 0 ? <p className="mt-1 text-xs text-muted">{fillTemplate(w.left, { count: count(step.left) })}</p> : null}
          </li>
        ))}
      </ol>
      {story.totals.paise !== null ? (
        <div className="flex items-baseline justify-between gap-3 rounded-2xl bg-emerald-600/10 px-4 py-3">
          <span className="text-sm font-medium text-emerald-900 dark:text-emerald-100">{w.funnel.money}</span>
          <span className="font-display text-2xl font-semibold tabular-nums text-emerald-900 dark:text-emerald-100">{formatPaise(story.totals.paise, "en")}</span>
        </div>
      ) : null}
    </div>
  );
}

/** One step in the live feed: who (new or not, and their city), what they did, how long ago. */
function FeedLine({ item, now, words, pageName }: { item: LinkFeedItem; now: number; words: Words; pageName: (path: string) => string }) {
  const f = words.story.feedWords;
  const who = item.isNew ? f.newOne : f.someone;
  const subject = item.city ? fillTemplate(f.inCity, { who, city: item.city }) : who;
  const action = item.what === "view" ? fillTemplate(f.view, { page: pageName(item.detail ?? "/") }) : (f[item.what as keyof typeof f] ?? item.what);
  const strong = ["whatsapp", "call", "paid", "booked"].includes(item.what);
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", strong ? "bg-accent" : "bg-primary/40")} />
      <p className="min-w-0 flex-1 text-sm text-fg">
        <span className="font-medium">{subject}</span> {action}
      </p>
      <span className="shrink-0 text-xs tabular-nums text-muted">{agoText(item.at, now, words.story.ago)}</span>
    </li>
  );
}

/** A labelled line in the link's details. */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[8rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-sm text-fg [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * One link's story (`/dashboard/marketing/link/?id=`): what it brought as a
 * big funnel, each day, what they looked at, where they're from, who they
 * are, the bookings it brought, a live feed of its latest visits (anonymous),
 * the link's details and how the numbers are counted. Copy, QR, Share, Edit
 * and Archive at the top. An email campaign's link (owners) reads the same.
 */
export function LinkStoryPage({ services }: { services: readonly { slug: string; name: string }[] }) {
  const { content, isOwner } = useDashboard();
  const words = content.marketing;
  const w = words.story;
  const toast = useToast();
  const [id, setId] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [period, setPeriod] = useState<MarketingPeriod>(DEFAULT_MARKETING_PERIOD);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [editing, setEditing] = useState(false);
  const [occasions, setOccasions] = useState<string[]>([]);
  const [codes, setCodes] = useState<string[]>([]);
  const [now] = useState(() => Date.now());
  const key = `${id}|${period}|${attempt}`;
  const serviceNames = Object.fromEntries(services.map((service) => [service.slug, service.name]));
  const pageName = (path: string) =>
    pageNameOf(path, { home: w.pageNames.home, services: w.pageNames.services, other: content.insights.other, tools: words.sheet.page.tools }, serviceNames);

  const readAddress = useEffectEvent(() => {
    const value = new URLSearchParams(window.location.search).get("id");
    if (value) setId(value);
    else setMissing(true);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadLinkStory(id, period).then(
      (story) => active && setLoad({ key, status: "ready", story }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, key, period]);

  // Edit offers the occasions used before and (owners) the offer codes.
  useEffect(() => {
    if (!editing) return;
    let active = true;
    loadMarketingOverview(null).then(
      (overview) => active && setOccasions(occasionsOf(overview.links)),
      () => undefined,
    );
    if (isOwner)
      loadOfferCodes().then(
        (list) => active && setCodes(list),
        () => undefined,
      );
    return () => {
      active = false;
    };
  }, [editing, isOwner]);

  const reload = () => setAttempt((value) => value + 1);
  const current = load?.key === key ? load : null;
  const shown = load?.status === "ready" ? load : null;
  const story = shown?.story ?? null;
  const back = { href: "/dashboard/marketing/", label: w.back };

  if (missing || (shown && !story)) {
    return (
      <div className="space-y-6">
        <PageHeader title={w.notFound} back={back} />
      </div>
    );
  }
  if (!story) {
    return (
      <div className="space-y-6">
        <PageHeader title={words.title} back={back} />
        {current?.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{words.error}</p>
            <Button variant="secondary" className="mt-4" onClick={reload}>
              <RotateCw className="size-4" aria-hidden />
              {words.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {w.loading}
          </p>
        )}
      </div>
    );
  }

  const link = story.link;
  const email = story.email;
  const platform = link ? placeOf(link.place).platform : "email";
  const url = link ? linkUrl(link, getPublicEnv().siteUrl) : null;
  const chart = storyChart(story.days);
  const totals = story.totals;
  const returning = Math.max(0, totals.visitors - totals.newVisitors);

  const archive = async (target: MarketingLink, archived: boolean) => {
    try {
      await archiveLink(target.id, archived);
      reload();
      toast({
        text: archived ? words.actions.archivedDone : words.actions.restoredDone,
        action: { label: words.actions.undo, run: () => void archiveLink(target.id, !archived).then(reload, () => toast({ text: words.errors.generic, tone: "error" })) },
      });
    } catch {
      toast({ text: words.errors.generic, tone: "error" });
    }
  };

  const action = "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg transition hover:-translate-y-0.5 hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  const subtitle = link
    ? [words.places[placeOf(link.place).key].label, link.occasion ? fillTemplate(words.occasion, { name: link.occasion }) : null].filter(Boolean).join(" · ")
    : email
      ? fillTemplate(words.sent, { date: formatDateTime(email.sentAt, "en", IST) })
      : "";

  return (
    <div className="space-y-6">
      <PageHeader
        back={back}
        title={
          <span className="inline-flex items-center gap-3">
            <PlatformMark platform={platform} size="lg" />
            <span className="min-w-0">{link?.name ?? email?.subject ?? words.platforms.email}</span>
          </span>
        }
        text={subtitle}
        badge={link?.archivedAt ? <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold text-muted">{words.archived}</span> : null}
        actions={
          link && url ? (
            <>
              <LinkActions name={link.name} url={url} words={words} />
              <button type="button" className={action} onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden />
                {words.actions.edit}
              </button>
              <button type="button" className={action} onClick={() => void archive(link, link.archivedAt === null)}>
                {link.archivedAt === null ? <Archive className="size-4" aria-hidden /> : <ArchiveRestore className="size-4" aria-hidden />}
                {link.archivedAt === null ? words.actions.archive : words.actions.restore}
              </button>
            </>
          ) : email ? (
            <Link href={`/dashboard/campaign/?id=${email.id}`} className={action}>
              <ExternalLink className="size-4" aria-hidden />
              {words.actions.openCampaign}
            </Link>
          ) : null
        }
      />

      <div className="flex justify-start">
        <Segmented
          label={words.periodLabel}
          value={periodKey(period)}
          onChange={(value) => setPeriod(MARKETING_PERIODS.find((item) => periodKey(item) === value) ?? DEFAULT_MARKETING_PERIOD)}
          options={MARKETING_PERIODS.map((item) => ({ value: periodKey(item), label: words.periods[periodKey(item)] }))}
        />
      </div>

      <div className={cn("space-y-4 transition-opacity", current ? "opacity-100" : "opacity-60")}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section className="relative overflow-hidden rounded-3xl border border-border/85 bg-surface p-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-6">
            <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1.5", PLATFORM_STYLE[platform].band)} />
            <h2 className="mb-4 font-display text-lg font-semibold text-fg">{w.funnelTitle}</h2>
            <StoryFunnel story={story} words={words} />
          </section>
          <Panel title={w.chartTitle}>
            <SeriesChart title={w.chartTitle} labels={[w.chart.visits, w.chart.chats]} rows={chart.rows} unit={chart.unit} />
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title={w.pages}>
            <BarList items={rankCounts(story.pages, 8).map((item) => ({ key: item.key, label: pageName(item.key), value: item.count }))} empty={w.noData} />
          </Panel>
          <Panel title={w.cities}>
            <BarList
              items={rankCounts(story.cities, 8).map((item) => ({
                key: item.key,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-muted" aria-hidden />
                    {item.key === "other" ? content.insights.other : item.key}
                  </span>
                ),
                value: item.count,
              }))}
              empty={w.noData}
            />
          </Panel>
          <Panel title={w.who}>
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-subtle px-3 py-2.5">
                  <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <UserPlus className="size-3.5" aria-hidden />
                    {w.newVisitors}
                  </p>
                  <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{count(totals.newVisitors)}</p>
                </div>
                <div className="rounded-2xl bg-subtle px-3 py-2.5">
                  <p className="text-xs text-muted">{w.returning}</p>
                  <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{count(returning)}</p>
                </div>
              </div>
              <BarList
                items={rankCounts(story.devices, 3).map((item) => ({
                  key: item.key,
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone className="size-3.5 text-muted" aria-hidden />
                      {w.devices[item.key as keyof typeof w.devices] ?? content.insights.other}
                    </span>
                  ),
                  value: item.count,
                }))}
                empty={w.noData}
              />
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={w.bookings}>
            {story.bookings.length === 0 ? (
              <p className="text-sm text-muted">{w.noBookings}</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {story.bookings.map((booking) => (
                  <li key={booking.id}>
                    <Link href={`/dashboard/booking/?id=${booking.id}`} className="flex items-center justify-between gap-3 py-2.5 transition hover:text-accent-ink">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-fg">{booking.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {serviceNames[booking.service] ?? booking.service} · {formatDateTime(booking.at, "en", IST)}
                        </span>
                      </span>
                      {booking.paise !== null ? <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{formatPaise(booking.paise, "en")}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={w.feed}>
            {story.feed.length === 0 ? (
              <p className="text-sm text-muted">{w.noFeed}</p>
            ) : (
              <ul className="space-y-3">
                {story.feed.map((item, index) => (
                  <FeedLine key={`${item.at}-${index}`} item={item} now={now} words={words} pageName={pageName} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {link && url ? (
          <Panel title={w.details.title}>
            <dl className="divide-y divide-border/70">
              <Detail label={w.details.opens}>
                {pageName(`/${link.lang}${link.page}`)} · {words.sheet.page.langs[link.lang]}
              </Detail>
              <Detail label={w.details.tags}>
                <span className="font-mono text-xs">
                  {[
                    ["utm_source", link.source],
                    ["utm_medium", link.medium],
                    ["utm_campaign", link.campaign],
                    ["utm_content", link.content],
                    ["utm_id", link.id],
                  ]
                    .filter(([, value]) => value)
                    .map(([name, value]) => `${name}=${value}`)
                    .join(" · ")}
                </span>
              </Detail>
              <Detail label={w.details.made}>{[link.createdByName, formatDateTime(link.createdAt, "en", IST)].filter(Boolean).join(" · ")}</Detail>
              <Detail label={w.details.code}>{link.offerCode ?? w.details.noCode}</Detail>
              <Detail label={w.details.link}>
                <span className="font-mono text-xs">{url}</span>
              </Detail>
            </dl>
          </Panel>
        ) : null}

        <details className="group rounded-3xl border border-border/85 bg-surface p-5 sm:p-6">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-display text-base font-semibold text-fg [&::-webkit-details-marker]:hidden">
            <Info className="size-4 text-accent-ink" aria-hidden />
            {w.about}
          </summary>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            {w.aboutLines.map((line) => (
              <li key={line} className="flex gap-2">
                <Sparkles className="mt-1 size-3.5 shrink-0 text-accent-ink" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        </details>
      </div>

      {editing && link ? (
        <EditLinkSheet
          link={link}
          hasVisits={link.hasVisits}
          words={words}
          services={services}
          occasions={occasions}
          codes={codes}
          onSaved={reload}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </div>
  );
}
