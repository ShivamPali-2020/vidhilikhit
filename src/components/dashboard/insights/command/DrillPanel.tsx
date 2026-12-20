"use client";

import { LoaderCircle, Mail, MessageCircle, Monitor, RotateCw, Smartphone, Tablet, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { loadClientRows, loadOriginRows, loadRecentVisitors, loadRows, loadToolPeople, loadToolVisits, loadVisitRows } from "@/lib/dashboard/insights-data";
import { furthestStep, sourceName, STRONG_STEPS } from "@/lib/insights/client-visits";
import { listFoot } from "@/lib/insights/paging";
import { isLive } from "@/lib/insights/live";
import { visitorName } from "@/lib/insights/person";
import { agoText } from "@/lib/marketing/cards";
import { istDay, type InsightsRange } from "@/lib/insights/periods";
import { rowsCsv, type CsvWords } from "@/lib/insights/rows-csv";
import { whatsappLink } from "@/lib/insights/view";
import { fillTemplate, formatDate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BookingRowItem, BookingStatus, ClientList, ClientRowItem, FreeToolKey, InterestedRowItem, MoneyRowItem, OriginFilter, PersonRowItem, RashiPeriod, RecentVisitorRowItem, RowsList, RowsPage, ToolDrillStep, ToolPersonRowItem, VisitFilter, VisitRowItem } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { dotted, IST, StatusPill } from "../../parts";
import { DrillSheet } from "../kit/DrillSheet";
import { Shimmer } from "../kit/parts";
import { useLoadOnView } from "../kit/useLoadOnView";
import { JourneyButton, useOpenJourney } from "../person/PersonJourney";
import { ClientActions } from "./ClientActions";

/**
 * A list a number opens, for a stretch of days (India dates). Visits can be
 * narrowed (`filter`: a step of the Journey, an outcome, a source, a device),
 * and Website's visits and bookings by where they came from (`origin`), each
 * with their own `title`.
 */
export type Drill = {
  list: DrillList;
  range: Pick<InsightsRange, "from" | "to">;
  filter?: VisitFilter;
  origin?: OriginFilter;
  /** The Clients tab's lists (`list: "clients"`): a stage, a badge or a month's new clients. */
  clients?: { list: ClientList; month?: string };
  /** A free tool's step (`list: "toolVisits"`): its visits. */
  tool?: { tool: FreeToolKey; step: ToolDrillStep };
  title?: string;
};
/** Every list a number opens: `insights_rows`' lists, clients, the free tools' (who to follow up with, a step's visits) and recent visitors (narrowed by `filter`'s source and device). */
export type DrillList = RowsList | "clients" | "toolPeople" | "toolVisits" | "recentVisitors";

const PAGE = 50;
/** The most rows a download asks for (the database's own limit). */
const FILE_ROWS = 2_000;

type Row = BookingRowItem | MoneyRowItem | VisitRowItem | PersonRowItem | InterestedRowItem | ClientRowItem | ToolPersonRowItem | RecentVisitorRowItem;

/** One page of a drill's rows: clients from `insights_client_rows`, Website's from `insights_origin_rows`, narrowed visits from `insights_visit_rows`, everything else from `insights_rows`. */
const pageOf = (drill: Drill, limit: number, offset = 0): Promise<RowsPage<Row>> =>
  drill.list === "clients"
    ? loadClientRows(drill.range, drill.clients ?? { list: "new" }, limit, offset)
    : drill.list === "toolPeople"
    ? loadToolPeople(drill.range, limit, offset)
    : drill.list === "recentVisitors"
    ? loadRecentVisitors(drill.range, { source: drill.filter?.source ?? null, device: drill.filter?.device ?? null }, limit, offset)
    : drill.list === "toolVisits"
    ? loadToolVisits(drill.range, drill.tool ?? { tool: "kundli", step: "opened" }, limit, offset)
    : drill.origin
    ? loadOriginRows(drill.range, drill.origin, limit, offset)
    : drill.list === "visits" && drill.filter
      ? loadVisitRows(drill.range, drill.filter, limit, offset)
      : loadRows<Row>(drill.list as RowsList, drill.range, limit, offset);
type State = { status: "loading" } | { status: "error" } | { status: "ready"; page: RowsPage<Row>; more: "idle" | "busy" | "failed" };

const when = (instant: string) => formatDateTime(instant, "en", IST);
const nameLink = "min-w-0 truncate font-semibold text-fg underline-offset-4 hover:text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded";
const clientHref = (email: string) => `/dashboard/client/?email=${encodeURIComponent(email)}`;
const pill = "inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The words a row needs, from the dashboard's content (also used for the download). */
function useWords() {
  const { content } = useDashboard();
  const w = content.insights;
  const visits = content.clients.detail.visits;
  const stepOf = (steps: number) => {
    const step = furthestStep(steps);
    return step ? { step, label: visits.steps[step] } : null;
  };
  return { content, w, visits, stepOf, source: (key: string) => sourceName(key, { direct: w.direct, other: w.other, unknown: w.unknown }) };
}

export function Line({ children, className }: { children: ReactNode; className?: string }) {
  return <li className={cn("flex flex-col gap-1.5 py-3.5 first:pt-0 last:pb-0", className)}>{children}</li>;
}

export function StepChip({ steps }: { steps: number }) {
  const { stepOf } = useWords();
  const step = stepOf(steps);
  if (!step) return null;
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STRONG_STEPS.includes(step.step) ? "bg-accent/15 text-accent-ink" : "bg-subtle text-muted")}>{step.label}</span>;
}

function BookingLine({ row, list, serviceNames }: { row: BookingRowItem; list: RowsList; serviceNames: Record<string, string> }) {
  const { content, w, source } = useWords();
  const lists = w.command.lists;
  const due = list === "requests" && row.confirmBy ? fillTemplate(lists.confirmBy, { when: when(row.confirmBy) }) : list === "links" && row.expiresAt ? fillTemplate(lists.expires, { when: when(row.expiresAt) }) : null;
  return (
    <Line>
      <div className="flex items-center justify-between gap-3">
        <Link href={`/dashboard/booking/?id=${row.id}`} className={nameLink}>
          {row.name || row.email}
        </Link>
        {row.paise === null ? null : <span className="shrink-0 font-semibold tabular-nums text-fg">{formatPaise(row.paise, "en")}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <StatusPill status={row.status as BookingStatus} labels={content.booking.statuses} />
        <span>{dotted(serviceNames[row.service] ?? row.service, when(row.startsAt))}</span>
      </div>
      <p className="text-xs text-muted">{dotted(w.consultations.ways[row.how], row.source ? source(row.source) : null, row.reference)}</p>
      {due ? <p className="text-xs font-medium text-accent-ink">{due}</p> : null}
    </Line>
  );
}

function MoneyLine({ row, serviceNames }: { row: MoneyRowItem; serviceNames: Record<string, string> }) {
  const { w } = useWords();
  const lists = w.command.lists;
  const refund = row.kind === "refund";
  const href = row.bookingId ? `/dashboard/booking/?id=${row.bookingId}` : clientHref(row.email);
  return (
    <Line>
      <div className="flex items-center justify-between gap-3">
        <Link href={href} className={nameLink}>
          {row.name || row.email}
        </Link>
        <span className={cn("shrink-0 font-semibold tabular-nums", refund ? "text-rose-700 dark:text-rose-300" : "text-fg")}>{formatPaise(row.paise, "en")}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", refund ? "bg-rose-600/10 text-rose-800 dark:text-rose-300" : "bg-subtle text-muted")}>{lists.kinds[row.kind]}</span>
        <span>{dotted(row.service ? (serviceNames[row.service] ?? row.service) : row.plan, when(row.at))}</span>
      </div>
      <p className="text-xs text-muted">
        {dotted(
          row.gateway ? (w.revenue.gateways[row.gateway] ?? row.gateway) : null,
          row.method ? (w.revenue.methods[row.method.toLowerCase()] ?? row.method) : null,
          row.offer,
        )}
      </p>
    </Line>
  );
}

function VisitLine({ row }: { row: VisitRowItem }) {
  const { w, visits, source } = useWords();
  const lists = w.command.lists;
  return (
    <Line>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate font-semibold text-fg">{dotted(source(row.source), row.campaign)}</p>
        <span className="shrink-0 text-xs text-muted">{when(row.startedAt)}</span>
      </div>
      <p className="truncate text-sm text-muted">{dotted(row.landing, visits.devices[row.device], row.city, row.views === 1 ? lists.pagesOne : fillTemplate(lists.pages, { count: row.views }))}</p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {row.newVisitor ? <span className="rounded-full bg-subtle px-2 py-0.5 font-medium text-muted">{lists.newVisitor}</span> : null}
        <StepChip steps={row.steps} />
        {row.person ? (
          <Link href={clientHref(row.person.email)} className="inline-flex items-center gap-1 font-medium text-accent-ink underline-offset-4 hover:underline">
            <UserRound className="size-3.5" aria-hidden />
            {fillTemplate(lists.signedInAs, { name: row.person.name || row.person.email })}
          </Link>
        ) : null}
        <JourneyButton who={{ visit: row.id }} name={row.person?.name || null} className="ml-auto h-7 px-2.5 text-xs" />
      </div>
    </Line>
  );
}

function PersonLine({ row }: { row: PersonRowItem }) {
  const { w } = useWords();
  const lists = w.command.lists;
  return (
    <Line>
      <div className="flex items-center justify-between gap-3">
        <Link href={clientHref(row.email)} className={nameLink}>
          {row.name || row.email}
        </Link>
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted">{fillTemplate(lists.visitsCount, { count: row.visits })}</span>
      </div>
      <p className="truncate text-sm text-muted">{dotted(row.email, row.phone)}</p>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>{fillTemplate(lists.lastSeen, { when: when(row.lastAt) })}</span>
        <StepChip steps={row.steps} />
        <JourneyButton who={{ email: row.email }} name={row.name || row.email} className="ml-auto h-7 px-2.5 text-xs" />
      </div>
    </Line>
  );
}

/** An interested client: who, which consultation, how far they got, with WhatsApp and email ready (also on the Journey tab). */
export function InterestedLine({ row, serviceNames }: { row: InterestedRowItem; serviceNames: Record<string, string> }) {
  const { w } = useWords();
  const lists = w.command.lists;
  const consultation = row.service ? (serviceNames[row.service] ?? row.service) : lists.aConsultation;
  const firstName = (row.name || "").split(" ")[0] ?? "";
  const chat = whatsappLink(row.phone, fillTemplate(lists.message, { name: firstName, consultation }));
  const mail = `mailto:${row.email}?subject=${encodeURIComponent(fillTemplate(lists.subject, { consultation }))}`;
  return (
    <Line className="gap-2">
      <div className="flex items-center justify-between gap-3">
        <Link href={clientHref(row.email)} className={nameLink}>
          {row.name || row.email}
        </Link>
        <span className="shrink-0 text-xs text-muted">{when(row.startedAt)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{consultation}</span>
        <StepChip steps={row.steps} />
      </div>
      <div className="flex flex-wrap gap-2">
        {chat ? (
          <a href={chat} target="_blank" rel="noopener noreferrer" className={pill}>
            <MessageCircle className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden />
            {lists.whatsapp}
          </a>
        ) : null}
        <a href={mail} className={pill}>
          <Mail className="size-4 text-accent-ink" aria-hidden />
          {lists.email}
        </a>
        <JourneyButton who={{ visit: row.visit }} name={row.name || row.email} />
      </div>
    </Line>
  );
}

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const;

/**
 * A recent visitor (also on the Journey tab): the client's name or "A visitor
 * from Pune", with a green dot while on the site now (seen in the last 2
 * minutes: `isLive()`); where they came from,
 * visits and pages; how far they got; when last seen. The whole row opens
 * their journey (a plain row outside a `PersonJourneyProvider`).
 */
export function RecentVisitorLine({ row }: { row: RecentVisitorRowItem }) {
  const { content, w, visits: visitWords, source } = useWords();
  const r = content.insights.journey.recent;
  const lists = w.command.lists;
  const open = useOpenJourney();
  const [now] = useState(() => Date.now());
  const Icon = DEVICE_ICON[row.device] ?? Monitor;
  const name = visitorName(row.person, row.city, w.person);
  const live = isLive(row.seenAt, now);
  const body = (
    <>
      <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-full", row.person ? "bg-primary font-display text-base font-semibold text-on-primary" : "bg-subtle text-muted")}>
        {row.person ? (name.trim().charAt(0).toUpperCase() || "?") : <Icon className="size-[18px]" aria-hidden />}
        {live ? (
          <span className="absolute -right-0.5 -top-0.5 flex size-3">
            <span aria-hidden className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex size-3 rounded-full border-2 border-surface bg-emerald-500" />
            <span className="sr-only">{r.now}</span>
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate font-semibold text-fg">{name}</span>
          <span className={cn("shrink-0 text-xs tabular-nums", live ? "font-medium text-emerald-700 dark:text-emerald-300" : "text-muted")}>{live ? r.now : agoText(row.lastAt, now, r.ago)}</span>
        </span>
        <span className="block truncate text-sm text-muted">
          {dotted(source(row.source), visitWords.devices[row.device], row.visits === 1 ? r.visitsOne : fillTemplate(r.visits, { count: row.visits }), row.views === 1 ? lists.pagesOne : fillTemplate(lists.pages, { count: row.views }))}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-xs">
          {row.newVisitor ? <span className="rounded-full bg-subtle px-2 py-0.5 font-medium text-muted">{lists.newVisitor}</span> : null}
          <StepChip steps={row.steps} />
        </span>
      </span>
    </>
  );
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      {open ? (
        <button
          type="button"
          onClick={() => open({ visit: row.visit })}
          aria-label={fillTemplate(w.person.openLabel, { name })}
          className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {body}
        </button>
      ) : (
        <div className="flex items-start gap-3 py-2.5">{body}</div>
      )}
    </li>
  );
}

/** What a client did with a free tool, in words: "Downloaded the PDF", or the Rashifal sign they read ("Read Mesh · Weekly"). */
export function useToolDid() {
  const { content } = useDashboard();
  const t = content.insights.website.tools;
  return (row: Pick<ToolPersonRowItem, "tool" | "did" | "detail">): string => {
    if (row.tool === "rashifal" && row.detail) {
      const [period, rashi] = row.detail.split("|") as [RashiPeriod, keyof typeof t.rashis];
      return fillTemplate(t.did.read, { rashi: t.rashis[rashi] ?? rashi, period: t.periods[period] ?? period });
    }
    return t.did[row.did];
  };
}

/** A client who used a free tool and hasn't booked since: who, which tool and what they did, with WhatsApp and email ready (also on the Free tools card). */
export function ToolPersonLine({ row }: { row: ToolPersonRowItem }) {
  const { content, w } = useWords();
  const t = content.insights.website.tools;
  const lists = w.command.lists;
  const did = useToolDid();
  const tool = t.names[row.tool];
  const firstName = (row.name || "").split(" ")[0] ?? "";
  const chat = whatsappLink(row.phone, fillTemplate(t.message, { name: firstName, tool }));
  const mail = `mailto:${row.email}?subject=${encodeURIComponent(fillTemplate(t.subject, { tool }))}`;
  return (
    <Line className="gap-2">
      <div className="flex items-center justify-between gap-3">
        <Link href={clientHref(row.email)} className={nameLink}>
          {row.name || row.email}
        </Link>
        <span className="shrink-0 text-xs text-muted">{when(row.startedAt)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className="font-medium text-fg">{tool}</span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", row.did === "pdf" ? "bg-accent/15 text-accent-ink" : "bg-subtle text-muted")}>{did(row)}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {chat ? (
          <a href={chat} target="_blank" rel="noopener noreferrer" className={pill}>
            <MessageCircle className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden />
            {lists.whatsapp}
          </a>
        ) : null}
        <a href={mail} className={pill}>
          <Mail className="size-4 text-accent-ink" aria-hidden />
          {lists.email}
        </a>
        <JourneyButton who={{ visit: row.visit }} name={row.name || row.email} />
      </div>
    </Line>
  );
}

/** A client: last seen, sessions, booked ahead or when they came back (a month's list), money (owners), with WhatsApp and email ready. */
function ClientLine({ row, list }: { row: ClientRowItem; list: ClientList }) {
  const { w } = useWords();
  const words = w.clients.list;
  const lists = w.command.lists;
  const day = (instant: string) => formatDate(istDay(Date.parse(instant)), "en");
  const firstName = (row.name || "").split(" ")[0] ?? "";
  const plan = list === "ending" && row.planEndsAt ? { plan: row.planName || "", when: day(row.planEndsAt) } : null;
  const message = plan ? fillTemplate(words.planMessage, { name: firstName, ...plan }) : fillTemplate(list === "drifting" || list === "lapsed" ? words.missYou : words.message, { name: firstName });
  const chat = whatsappLink(row.phone, message);
  const mail = `mailto:${row.email}?subject=${encodeURIComponent(words.subject)}`;
  const cohort = list === "cohort";
  return (
    <Line className="gap-2">
      <div className="flex items-center justify-between gap-3">
        <Link href={clientHref(row.email)} className={nameLink}>
          {row.name || row.email}
        </Link>
        {row.paise === null ? null : (
          <span className="shrink-0 text-right">
            <span className="block font-semibold tabular-nums text-fg">{formatPaise(row.paise, "en")}</span>
            <span className="block text-[11px] text-muted">{words.paid}</span>
          </span>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <span>{dotted(
          cohort && row.firstAt ? fillTemplate(words.firstAt, { when: day(row.firstAt) }) : row.lastSeen ? fillTemplate(words.lastSeen, { when: day(row.lastSeen) }) : null,
          row.sessions === 1 ? words.sessionsOne : fillTemplate(words.sessions, { count: row.sessions }),
        )}</span>
        {plan ? (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-ink">{fillTemplate(words.planEnds, plan)}</span>
        ) : cohort ? (
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", row.backAt ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300" : "bg-subtle text-muted")}>
            {row.backAt ? fillTemplate(words.back, { when: day(row.backAt) }) : words.notBack}
          </span>
        ) : row.aheadAt ? (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-ink">{fillTemplate(words.ahead, { when: day(row.aheadAt) })}</span>
        ) : null}
      </p>
      <div className="flex flex-wrap gap-2">
        {chat ? (
          <a href={chat} target="_blank" rel="noopener noreferrer" className={pill}>
            <MessageCircle className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden />
            {lists.whatsapp}
          </a>
        ) : null}
        <a href={mail} className={pill}>
          <Mail className="size-4 text-accent-ink" aria-hidden />
          {lists.email}
        </a>
      </div>
    </Line>
  );
}

function LineFor({ list, row, serviceNames, clients }: { list: DrillList; row: Row; serviceNames: Record<string, string>; clients?: ClientList }) {
  switch (list) {
    case "clients":
      return <ClientLine row={row as ClientRowItem} list={clients ?? "new"} />;
    case "money":
      return <MoneyLine row={row as MoneyRowItem} serviceNames={serviceNames} />;
    case "visits":
    case "toolVisits":
      return <VisitLine row={row as VisitRowItem} />;
    case "toolPeople":
      return <ToolPersonLine row={row as ToolPersonRowItem} />;
    case "recentVisitors":
      return <RecentVisitorLine row={row as RecentVisitorRowItem} />;
    case "signedIn":
      return <PersonLine row={row as PersonRowItem} />;
    case "interested":
      return <InterestedLine row={row as InterestedRowItem} serviceNames={serviceNames} />;
    default:
      return <BookingLine row={row as BookingRowItem} list={list} serviceNames={serviceNames} />;
  }
}

/**
 * The list behind a number, in the side sheet: 50 rows at a time with Show
 * more, the total (and for money the sum, for visits the visitors) on top,
 * and Download CSV for the whole list. Each row opens the booking or the
 * client; the interested have WhatsApp and email buttons with a message
 * ready, and visits and people a Journey button (their journey's sheet). Mount it with a new `key` for each drill so a new list starts
 * fresh.
 */
export function DrillPanel({ drill, serviceNames, onClose }: { drill: Drill; serviceNames: Record<string, string>; onClose: () => void }) {
  const { content, isOwner } = useDashboard();
  const { w, visits, stepOf } = useWords();
  const lists = w.command.lists;
  const tools = w.website.tools;
  const did = useToolDid();
  const { list } = drill;
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    pageOf(drill, PAGE).then(
      (page) => active && setState({ status: "ready", page, more: "idle" }),
      () => active && setState({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [drill, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  };

  const showMore = async () => {
    if (state.status !== "ready" || state.more === "busy" || state.page.rows.length >= state.page.total) return;
    const { page } = state;
    setState({ ...state, more: "busy" });
    try {
      const next = await pageOf(drill, PAGE, page.rows.length);
      setState({ status: "ready", page: { ...next, rows: [...page.rows, ...next.rows] }, more: "idle" });
    } catch {
      setState({ status: "ready", page, more: "failed" });
    }
  };

  const words: CsvWords = {
    columns: lists.columns,
    service: (slug) => (slug ? (serviceNames[slug] ?? slug) : ""),
    status: (status) => content.booking.statuses[status as BookingStatus] ?? status,
    how: (how) => w.consultations.ways[how as BookingRowItem["how"]] ?? how,
    kind: (kind) => lists.kinds[kind as MoneyRowItem["kind"]] ?? kind,
    device: (device) => visits.devices[device as VisitRowItem["device"]] ?? device,
    reached: (steps) => stepOf(steps)?.label ?? "",
    tool: (tool) => tools.names[tool as FreeToolKey] ?? tool,
    did,
    when,
    day: (instant) => formatDate(istDay(Date.parse(instant)), "en"),
  };
  const download = async () => rowsCsv(list, (await pageOf(drill, FILE_ROWS)).rows, isOwner, words);

  const page = state.status === "ready" ? state.page : null;
  const title = drill.title ?? (list === "clients" ? w.clients.title : lists.titles[list]);
  const foot = state.status === "ready" ? listFoot(state.page.rows.length, state.page.total, state.more, PAGE) : "none";
  // Infinite scrolling: the next page loads as the list's foot comes near.
  const footRef = useLoadOnView(foot === "auto", page?.rows.length ?? 0, () => void showMore());
  const text = !page
    ? undefined
    : list === "money" && page.paise !== undefined
      ? fillTemplate(lists.moneyNote, { count: page.total.toLocaleString("en-IN"), money: formatPaise(page.paise, "en") })
      : list === "bookings" && typeof page.paise === "number"
        ? fillTemplate(lists.broughtNote, { count: page.total.toLocaleString("en-IN"), money: formatPaise(page.paise, "en") })
      : (list === "visits" || list === "toolVisits") && page.visitors !== undefined
        ? fillTemplate(lists.visitsNote, { visitors: page.visitors.toLocaleString("en-IN"), visits: page.total.toLocaleString("en-IN") })
        : list === "clients" && page.subscribed !== undefined
          ? fillTemplate(w.clients.list.note, { count: page.total.toLocaleString("en-IN"), subscribed: page.subscribed.toLocaleString("en-IN") })
          : fillTemplate(lists.total, { count: page.total.toLocaleString("en-IN") });

  return (
    <DrillSheet title={title} text={text} download={page && page.total > 0 ? download : null} onClose={onClose}>
      {state.status === "loading" ? (
        <div role="status" aria-label={lists.loading} className="space-y-4">
          {[0, 1, 2, 3, 4].map((at) => (
            <div key={at} className="space-y-2">
              <Shimmer className="h-4 w-2/3" />
              <Shimmer className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : state.status === "error" ? (
        <div role="alert" className="rounded-2xl border border-border p-5 text-center">
          <p className="text-fg">{lists.error}</p>
          <Button variant="secondary" className="mt-3 h-9 px-4" onClick={retry}>
            <RotateCw className="size-4" aria-hidden />
            {w.retry}
          </Button>
        </div>
      ) : state.page.rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{lists.empty}</p>
      ) : (
        <div className="space-y-4">
          {isOwner && list === "clients" ? (
            <ClientActions
              title={title}
              total={state.page.total}
              subscribed={state.page.subscribed ?? 0}
              cap={FILE_ROWS}
              load={async () => (await pageOf(drill, FILE_ROWS)).rows as ClientRowItem[]}
            />
          ) : null}
          <ul className="divide-y divide-border/70">
            {state.page.rows.map((row, at) => (
              <LineFor key={"id" in row && row.id ? `${row.id}-${at}` : "visitor" in row ? row.visitor : "email" in row ? row.email : at} list={list} row={row} serviceNames={serviceNames} clients={drill.clients?.list} />
            ))}
          </ul>
          {foot === "auto" || foot === "busy" || foot === "failed" ? (
            <div ref={footRef} className="flex flex-col items-center gap-2 pb-2 text-center">
              <p className="text-xs tabular-nums text-muted">
                {fillTemplate(content.common.showing, { shown: state.page.rows.length.toLocaleString("en-IN"), total: state.page.total.toLocaleString("en-IN") })}
              </p>
              {foot === "busy" ? (
                <p role="status" className="inline-flex h-9 items-center gap-2 text-sm text-muted">
                  <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />
                  {lists.loading}
                </p>
              ) : (
                <Button variant="secondary" className="h-9 px-4" onClick={() => void showMore()}>
                  {foot === "failed" ? (
                    <>
                      <RotateCw className="size-4" aria-hidden />
                      {w.retry}
                    </>
                  ) : (
                    lists.more
                  )}
                </Button>
              )}
              {foot === "failed" ? (
                <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                  {lists.error}
                </p>
              ) : null}
            </div>
          ) : foot === "end" ? (
            <p className="pb-2 text-center text-xs tabular-nums text-muted">{fillTemplate(lists.end, { count: state.page.total.toLocaleString("en-IN") })}</p>
          ) : null}
        </div>
      )}
    </DrillSheet>
  );
}
