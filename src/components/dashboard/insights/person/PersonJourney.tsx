"use client";

import { CalendarCheck, ChevronRight, Clock, Eye, Flag, Monitor, MousePointerClick, Route, RotateCw, Smartphone, Tablet, UserRound } from "lucide-react";
import Link from "next/link";
import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { loadPerson } from "@/lib/dashboard/insights-data";
import { furthestStep, visitOrigin } from "@/lib/insights/client-visits";
import { durationText, gapText, personDid, rashiPage, visitorName, visitTimeline, type StepPhase, type TimelinePage } from "@/lib/insights/person";
import { pageNameOf } from "@/lib/marketing/cards";
import { fillTemplate, formatDateTime, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BookingStatus, FreeToolKey, PersonJourney, PersonKey, PersonVisit, RashiPeriod } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { dotted, IST, StatusPill } from "../../parts";
import { Sheet } from "../../ui/Sheet";
import { Shimmer } from "../kit/parts";

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const;
/** A step's pill by what it is: booking and paying in the Journey's phase colours, booked in gold, tools in the brand's, chats in green. */
const PHASE_PILL: Record<StepPhase, string> = {
  book: "bg-chart-phase-2/15 text-fg",
  pay: "bg-chart-phase-3/15 text-fg",
  booked: "bg-accent/20 font-semibold text-accent-ink",
  tool: "bg-primary/10 text-primary",
  chat: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  code: "bg-subtle text-muted",
};
const PHASE_DOT: Record<StepPhase, string> = {
  book: "bg-chart-phase-2",
  pay: "bg-chart-phase-3",
  booked: "bg-accent",
  tool: "bg-primary",
  chat: "bg-emerald-500",
  code: "bg-muted",
};

type Open = (key: PersonKey) => void;
const OpenContext = createContext<Open | null>(null);

/** Opens a person's journey, or null outside a `PersonJourneyProvider` (the row then shows no Journey button). */
export const useOpenJourney = (): Open | null => useContext(OpenContext);

/**
 * Lets anything inside open a person's journey (Insights' lists, the
 * Journey tab's interested, the Free tools card's Follow up, a client's
 * page) in a side sheet over the page, a list's sheet included. `onClient`:
 * the client's own page, which leaves out Open client.
 */
export function PersonJourneyProvider({ serviceNames, onClient = false, children }: { serviceNames: Record<string, string>; onClient?: boolean; children: ReactNode }) {
  const [key, setKey] = useState<PersonKey | null>(null);
  return (
    <OpenContext.Provider value={setKey}>
      {children}
      {key ? <PersonSheet key={JSON.stringify(key)} who={key} serviceNames={serviceNames} onClient={onClient} onClose={() => setKey(null)} /> : null}
    </OpenContext.Provider>
  );
}

/** The Journey button on a row: opens that visit's person (or client's) journey; nothing outside a provider. `children`: its own words. */
export function JourneyButton({ who, name, className, children }: { who: PersonKey; name?: string | null; className?: string; children?: ReactNode }) {
  const open = useOpenJourney();
  const { content } = useDashboard();
  const w = content.insights.person;
  if (!open) return null;
  return (
    <button
      type="button"
      onClick={() => open(who)}
      aria-label={children ? undefined : name ? fillTemplate(w.openLabel, { name }) : w.openVisitor}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-fg transition-colors hover:border-accent/60 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
    >
      <Route className="size-4 text-accent-ink" aria-hidden />
      {children ?? w.open}
    </button>
  );
}

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; journey: PersonJourney | null };

/** A website page's name in the dashboard's words: Home, a consultation, a free tool, a Rashifal sign and period ("Rashifal: Mesh · Weekly"). Also the Live page's. */
export function usePageName(serviceNames: Record<string, string>) {
  const { content } = useDashboard();
  const w = content.insights.person;
  const visits = content.clients.detail.visits;
  const tools = content.insights.website.tools;
  return (path: string): string => {
    const sign = rashiPage(path);
    if (sign) {
      return fillTemplate(w.rashiPage, {
        rashi: tools.rashis[sign.rashi as keyof typeof tools.rashis] ?? sign.rashi,
        period: tools.periods[sign.period as RashiPeriod] ?? sign.period,
      });
    }
    return pageNameOf(path, { home: visits.pageNames.home, services: visits.pageNames.services, other: content.insights.other, tools: content.marketing.sheet.page.tools }, serviceNames);
  };
}

function useWords(serviceNames: Record<string, string>) {
  const { content } = useDashboard();
  const w = content.insights.person;
  const visits = content.clients.detail.visits;
  const tools = content.insights.website.tools;
  const pageName = usePageName(serviceNames);
  const duration = (seconds: number) => (seconds < 1 ? w.under : durationText(seconds, w.duration));
  const sources = { direct: content.insights.direct, other: content.insights.other, unknown: content.insights.unknown };
  const toolName = (tool: string) => tools.names[tool as FreeToolKey] ?? tool;
  return { content, w, visits, tools, pageName, duration, sources, toolName };
}

function Stat({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-bg/40 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </p>
      <p className="mt-0.5 truncate font-display text-lg font-semibold tabular-nums text-fg">{value}</p>
    </div>
  );
}

/** One visit on the timeline: when, where from, how long; then each page with its time and the steps taken there. */
function VisitBlock({ visit, number, serviceNames }: { visit: PersonVisit; number: number; serviceNames: Record<string, string> }) {
  const { content, w, visits, pageName, duration, sources, toolName } = useWords(serviceNames);
  const pages: TimelinePage[] = visitTimeline(visit);
  const Icon = DEVICE_ICON[visit.device] ?? Monitor;
  const origin = visitOrigin(visit, sources);
  const length = Math.max(0, (Date.parse(visit.lastAt) - Date.parse(visit.startedAt)) / 1000);
  const stepText = (name: string, detail: string | null) => {
    const template = w.events[name as keyof typeof w.events] ?? name;
    return fillTemplate(template, { tool: detail ? toolName(detail) : "", code: (detail ?? "").split(":")[0]!.toUpperCase() });
  };
  return (
    <li className="relative pl-8">
      <span aria-hidden className="absolute left-0 top-0.5 grid size-6 place-items-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-on-primary ring-4 ring-surface">
        {number}
      </span>
      <span className="sr-only">{fillTemplate(w.visitCount, { count: number })}</span>
      <div className="rounded-2xl border border-border/80 bg-bg/40 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-semibold text-fg">{formatWeekdayDateTime(visit.startedAt, "en", IST)}</p>
          <p className="inline-flex items-center gap-1 text-xs tabular-nums text-muted">
            <Clock className="size-3.5" aria-hidden />
            {duration(length)}
          </p>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <Icon className="size-3.5" aria-hidden />
          <span>{dotted(origin ? fillTemplate(visits.from, { source: origin }) : visits.direct, visit.campaign, visit.city, content.insights.langs[visit.lang])}</span>
          {visit.newVisitor ? <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted">{w.newVisitor}</span> : null}
        </p>
        <ol className="mt-3 space-y-0">
          {pages.map((page, at) => (
            <li key={`${page.at}-${at}`} className="relative pb-3 pl-5 last:pb-0">
              {at < pages.length - 1 ? <span aria-hidden className="absolute bottom-0 left-[5px] top-3 w-px bg-border" /> : null}
              <span aria-hidden className={cn("absolute left-0 top-1.5 size-[11px] rounded-full border-2 border-surface", at === 0 ? "bg-accent" : "bg-muted/60")} />
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm text-fg [overflow-wrap:anywhere]">{pageName(page.path)}</p>
                {page.seconds !== null ? <span className="shrink-0 text-xs tabular-nums text-muted">{duration(page.seconds)}</span> : null}
              </div>
              {page.steps.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {page.steps.map((step, index) => (
                    <span key={`${step.at}-${index}`} className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs", PHASE_PILL[step.phase])}>
                      <span aria-hidden className={cn("size-1.5 rounded-full", PHASE_DOT[step.phase])} />
                      {stepText(step.name, step.detail)}
                    </span>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        {visit.events.length >= 80 ? <p className="mt-3 text-xs text-muted">{w.capped}</p> : null}
        {visit.booking ? (
          <Link
            href={`/dashboard/booking/?id=${visit.booking.id}`}
            className="mt-3 flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-sm font-medium text-fg transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <CalendarCheck className="size-4 shrink-0 text-accent-ink" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{fillTemplate(w.booking, { service: serviceNames[visit.booking.service] ?? visit.booking.service })}</span>
            <StatusPill status={visit.booking.status as BookingStatus} labels={content.booking.statuses} />
            <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function Journey({ journey, serviceNames, onClient }: { journey: PersonJourney; serviceNames: Record<string, string>; onClient: boolean }) {
  const { w, visits, tools, duration, sources, toolName } = useWords(serviceNames);
  const first = visitOrigin({ source: journey.first.source, linkName: journey.first.linkName }, sources);
  const step = furthestStep(journey.steps);
  const did = personDid(journey);
  const Icon = DEVICE_ICON[journey.device] ?? Monitor;
  const chips: { key: string; label: string; strong?: boolean }[] = [
    ...(did.booked ? [{ key: "booked", label: w.did.booked, strong: true }] : []),
    ...did.tools.map(({ tool, pdf }) => ({ key: `tool-${tool}`, label: fillTemplate(pdf ? w.did.toolPdf : w.did.tool, { tool: toolName(tool) }) })),
    ...did.rashis.map((rashi) => ({ key: `rashi-${rashi}`, label: fillTemplate(w.did.rashi, { rashi: tools.rashis[rashi as keyof typeof tools.rashis] ?? rashi }) })),
    ...(did.whatsapp ? [{ key: "whatsapp", label: w.did.whatsapp }] : []),
    ...(did.call ? [{ key: "call", label: w.did.call }] : []),
    ...did.codes.map((code) => ({ key: `code-${code}`, label: fillTemplate(w.did.code, { code }) })),
  ];
  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <Icon className="size-4" aria-hidden />
          <span>{dotted(visits.devices[journey.device], journey.city, journey.newVisitor ? w.newVisitor : w.returning, journey.browsers > 1 ? fillTemplate(w.browsers, { count: journey.browsers }) : null)}</span>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg">
          <Flag className="size-4 text-accent-ink" aria-hidden />
          <span>{dotted(fillTemplate(w.firstSeen, { when: formatDateTime(journey.firstAt, "en", IST) }), first ? fillTemplate(w.firstFrom, { source: first }) : w.firstDirect)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {journey.ref ? <span className="rounded-full bg-subtle px-2.5 py-1 font-mono text-xs text-muted">{fillTemplate(w.ref, { ref: journey.ref })}</span> : null}
          {journey.person && !onClient ? (
            <Link
              href={`/dashboard/client/?email=${encodeURIComponent(journey.person.email)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <UserRound className="size-4" aria-hidden />
              {w.openClient}
            </Link>
          ) : null}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat icon={RotateCw} label={w.stats.visits} value={journey.visits.toLocaleString("en-IN")} />
        <Stat icon={Eye} label={w.stats.pages} value={journey.views.toLocaleString("en-IN")} />
        <Stat icon={Clock} label={w.stats.time} value={duration(journey.seconds)} />
        <Stat icon={MousePointerClick} label={w.stats.furthest} value={step ? visits.steps[step] : w.furthestNone} />
      </section>

      {chips.length > 0 ? (
        <section>
          <h3 className="text-sm font-semibold text-fg">{w.didTitle}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <span
                key={chip.key}
                className={cn("rounded-full px-2.5 py-1 text-xs font-medium", chip.strong ? "bg-accent/20 text-accent-ink" : "bg-subtle text-fg")}
              >
                {chip.label}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <h3 className="text-sm font-semibold text-fg">{w.timelineTitle}</h3>
        <ol className="mt-3">
          {journey.rows.map((visit, at) => {
            const older = journey.rows[at + 1];
            return (
              <Fragment key={visit.id}>
                <VisitBlock visit={visit} number={journey.rows.length - at} serviceNames={serviceNames} />
                {older ? (
                  <li aria-hidden className="relative my-1 h-8 pl-8">
                    <span className="absolute bottom-0 left-3 top-0 border-l-2 border-dashed border-border" />
                    <span className="absolute left-8 top-1/2 -translate-y-1/2 text-xs italic text-muted">{gapText(older.lastAt, visit.startedAt, w.gap)}</span>
                  </li>
                ) : null}
              </Fragment>
            );
          })}
        </ol>
        {journey.rows.length < journey.visits ? <p className="mt-3 text-xs text-muted">{fillTemplate(w.newest, { count: journey.rows.length })}</p> : null}
      </section>

      <p className="border-t border-border/70 pt-4 text-xs leading-relaxed text-muted">{w.note}</p>
    </div>
  );
}

/**
 * A person's journey (`insights_person`; docs/dashboard/SKILL.md → Insights
 * → A person's journey): who (the client, else "A visitor from {city}"),
 * where they first came from, their totals and what they did, then every
 * visit kept, newest first: each page with the time spent on it and the
 * steps taken there, the booking it led to, and the gap between visits.
 */
function PersonSheet({ who, serviceNames, onClient, onClose }: { who: PersonKey; serviceNames: Record<string, string>; onClient: boolean; onClose: () => void }) {
  const { content } = useDashboard();
  const w = content.insights.person;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadPerson(who).then(
      (journey) => active && setLoad({ status: "ready", journey }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [who, attempt]);

  const journey = load.status === "ready" ? load.journey : null;
  const title = journey ? visitorName(journey.person, journey.city, w) : w.visitor;
  const head = (
    <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-ink">
      <Route className="size-3.5" aria-hidden />
      {w.open}
    </p>
  );

  return (
    <Sheet side title={load.status === "ready" ? title : w.open} head={load.status === "ready" ? head : undefined} closeLabel={content.insights.kit.close} onClose={onClose}>
      {load.status === "loading" ? (
        <div role="status" aria-label={w.loading} className="space-y-4">
          <Shimmer className="h-4 w-2/3" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((at) => (
              <Shimmer key={at} className="h-16" />
            ))}
          </div>
          {[0, 1].map((at) => (
            <Shimmer key={at} className="h-40" />
          ))}
        </div>
      ) : load.status === "error" ? (
        <div role="alert" className="rounded-2xl border border-border p-5 text-center">
          <p className="text-fg">{w.error}</p>
          <Button
            variant="secondary"
            className="mt-3 h-9 px-4"
            onClick={() => {
              setLoad({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            <RotateCw className="size-4" aria-hidden />
            {content.insights.retry}
          </Button>
        </div>
      ) : journey === null || journey.rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{w.empty}</p>
      ) : (
        <Journey journey={journey} serviceNames={serviceNames} onClient={onClient} />
      )}
    </Sheet>
  );
}
