"use client";

import { ChevronDown, Loader2, Mail, MessageCircle, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type Ref } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { loadPaymentProblems, noteWhatsAppReminder } from "@/lib/dashboard/insights-data";
import { isLive } from "@/lib/insights/live";
import { comebackOrigin, pagesUntil, paidForIn, problemId } from "@/lib/insights/payments";
import type { InsightsRange } from "@/lib/insights/periods";
import { whatsappLink } from "@/lib/insights/view";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, PaymentComeback, PaymentOutcome, PaymentProblemRow, PaymentReminder } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { IST } from "../../parts";
import { ChoiceChips } from "../../ui/controls";
import { LoadMore } from "../../ui/LoadMore";
import { useToast } from "../../ui/Toaster";
import { LiveDot } from "../../live/LiveLine";
import { Card, count } from "../charts";
import { useOpenJourney } from "../person/PersonJourney";

const PAGE = 20;
export const FILTERS = ["all", "lost", "open", "recovered", "other", "back"] as const;
const LANGUAGES: readonly Locale[] = ["en", "hi", "mr"];
export type ProblemFilter = (typeof FILTERS)[number];

const OUTCOME_CLASS: Record<PaymentOutcome, string> = {
  recovered: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  other: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  open: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  lost: "bg-rose-600/15 text-rose-800 dark:text-rose-200",
};

type List = { key: string; status: "ready" | "error"; rows: PaymentProblemRow[]; total: number };

/**
 * Who had trouble paying in the period (not the team's own tests), newest
 * first, filtered by how it ended (`filter`, also set from "Did they pay in
 * the end?"), a page at a time. Each opens to every try (when, how, the
 * gateway's code and words), Send reminder (the email again), a WhatsApp
 * message in their language (noted when opened), every reminder with who and
 * when, and their booking. A row whose person came back to the website after
 * their last failed try says when and from where, and opens their journey. `highlight` (a pay alert's problem) is read on for, a few pages at
 * most, then opened, ringed and scrolled to.
 */
export function ProblemList({
  range,
  filter,
  onFilter,
  older,
  serviceNames,
  localNames,
  highlight = null,
  ref,
}: {
  range: InsightsRange;
  filter: ProblemFilter;
  onFilter: (filter: ProblemFilter) => void;
  older: number;
  serviceNames: Record<string, string>;
  /** Consultation names in Hindi and Marathi, for the WhatsApp message in the client's language. */
  localNames: Partial<Record<Locale, Record<string, string>>>;
  highlight?: string | null;
  ref?: Ref<HTMLDivElement>;
}) {
  const { content } = useDashboard();
  const w = content.insights;
  const p = w.payments;
  const key = `${range.from}|${range.to}|${filter}`;
  const [list, setList] = useState<List>({ key: "", status: "ready", rows: [], total: 0 });
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    pagesUntil((offset) => loadPaymentProblems(range, filter, PAGE, offset), highlight).then(
      (page) => active && setList({ key, status: "ready", rows: page.rows, total: page.total }),
      () => active && setList({ key, status: "error", rows: [], total: 0 }),
    );
    return () => {
      active = false;
    };
  }, [key, range, filter, attempt, highlight]);

  const more = () => {
    setLoadingMore(true);
    loadPaymentProblems(range, filter, PAGE, list.rows.length)
      .then(
        (page) => setList((current) => (current.key === key ? { ...current, rows: [...current.rows, ...page.rows], total: page.total } : current)),
        () => undefined,
      )
      .finally(() => setLoadingMore(false));
  };

  const current = list.key === key ? list : null;

  return (
    <div ref={ref} className="scroll-mt-36 lg:scroll-mt-24">
      <Card title={p.listTitle} how={p.listHow}>
        <ChoiceChips label={p.filter} value={filter} onChange={onFilter} choices={FILTERS.map((value) => ({ value, label: p.filters[value] }))} className="mb-4 mt-2" />
        {current === null ? (
          <div role="status" aria-label={w.loading} className="space-y-3">
            {[0, 1, 2].map((at) => (
              <div key={at} className="h-20 rounded-2xl bg-subtle motion-safe:animate-pulse" />
            ))}
          </div>
        ) : current.status === "error" ? (
          <div role="alert" className="py-6 text-center">
            <p className="text-sm text-fg">{w.error}</p>
            <Button variant="secondary" className="mt-3" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {w.retry}
            </Button>
          </div>
        ) : current.rows.length === 0 ? (
          <p className="rounded-2xl bg-subtle/60 px-4 py-10 text-center text-sm text-muted">{p.none}</p>
        ) : (
          <>
            <ul className="space-y-3">
              {current.rows.map((row) => (
                <ProblemRow key={problemId(row)} row={row} serviceNames={serviceNames} localNames={localNames} highlighted={highlight !== null && problemId(row) === highlight} />
              ))}
            </ul>
            <LoadMore shown={current.rows.length} total={current.total} more={current.rows.length < current.total} loading={loadingMore} onMore={more} />
          </>
        )}
        {older > 0 ? <p className="mt-3 text-xs text-muted">{fillTemplate(p.older, { count: count(older) })}</p> : null}
      </Card>
    </div>
  );
}

/** One person who had trouble paying: who (and their language), for what, how it ended, whether they came back, the reminders sent, and every try underneath. */
function ProblemRow({
  row,
  serviceNames,
  localNames,
  highlighted,
}: {
  row: PaymentProblemRow;
  serviceNames: Record<string, string>;
  localNames: Partial<Record<Locale, Record<string, string>>>;
  highlighted: boolean;
}) {
  const { content, token, firstName } = useDashboard();
  const toast = useToast();
  const p = content.insights.payments;
  const [open, setOpen] = useState(highlighted);
  const item = useRef<HTMLLIElement>(null);
  // A pay alert's problem: brought into view once it's in the list.
  useEffect(() => {
    if (!highlighted) return;
    const frame = requestAnimationFrame(() => item.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [highlighted]);
  const [reminders, setReminders] = useState<PaymentReminder[]>(row.reminders ?? []);
  const [sending, setSending] = useState(false);
  // The WhatsApp message's language: theirs, unless the team picks another.
  const [chatLanguage, setChatLanguage] = useState<Locale>(row.locale);
  const target = { bookingId: row.bookingId, orderId: row.orderId };
  const canRemind = row.outcome === "open" || row.outcome === "lost";

  const remind = async () => {
    setSending(true);
    try {
      const { at } = await api.remindPayment(row.bookingId ? { bookingId: row.bookingId } : { orderId: row.orderId ?? "" }, token);
      setReminders((list) => [...list, { kind: "email", at, by: firstName || null }]);
      toast({ text: fillTemplate(p.remindDone, { name: row.name || row.email }) });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : "";
      toast({ text: code === "nothing_to_pay" ? p.remindErrors.nothing_to_pay : p.remindErrors.generic, tone: "error" });
    } finally {
      setSending(false);
    }
  };

  // Opening the chat is noted (who and when); the chat opens either way.
  const chatted = () => {
    noteWhatsAppReminder(target).then(
      (at) => setReminders((list) => [...list, { kind: "whatsapp", at, by: firstName || null }]),
      () => undefined,
    );
  };
  const what = row.what === "booking" ? (row.service ? (serviceNames[row.service] ?? row.service) : p.what.booking) : row.what === "plan" ? (row.plan ?? p.what.plan) : (row.plan ?? p.what.credits);
  const name = row.name || row.email;
  const chatWhat = paidForIn(row, chatLanguage, { ...localNames, en: serviceNames }, p.what);
  const chat = whatsappLink(row.phone, fillTemplate(p.whatsappTexts[chatLanguage], { name: row.name || "", what: chatWhat }));
  const last = row.tries.at(-1);

  return (
    <li ref={item} aria-current={highlighted ? "true" : undefined} className={cn("scroll-mt-36 rounded-2xl border bg-bg/60 lg:scroll-mt-24", highlighted ? "border-accent-ink/60 ring-2 ring-accent/50" : "border-border/80")}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="min-w-0 flex-1 basis-56">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-fg">{name}</span>
            <span lang={row.locale} className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
              {p.languages[row.locale]}
            </span>
          </span>
          <span className="block truncate text-sm text-muted">
            {[what, row.startsAt ? formatDateTime(row.startsAt, "en", IST) : null].filter(Boolean).join(" · ")}
          </span>
          {last ? (
            <span className="mt-1 block text-xs text-muted">
              {p.categories[last.category] ?? last.category} · {formatDateTime(row.lastAt, "en", IST)}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", OUTCOME_CLASS[row.outcome])}>{p.outcomes[row.outcome]}</span>
          <span className="text-xs tabular-nums text-muted">{row.tries.length === 1 ? p.oneTry : fillTemplate(p.triesCount, { count: row.tries.length })}</span>
          <ChevronDown className={cn("size-4 text-muted transition-transform", open && "rotate-180")} aria-hidden />
        </span>
      </button>
      {row.cameBack ? <CameBack back={row.cameBack} name={name} /> : null}
      {open ? (
        <div className="space-y-3 border-t border-border/70 px-4 py-3">
          {row.followedUp || reminders.length > 0 ? (
            <ul className="space-y-0.5 text-xs text-muted">
              {row.followedUp ? <li>{fillTemplate(p.followedUp, { when: formatDateTime(row.followedUp, "en", IST) })}</li> : null}
              {reminders.map((reminder) => (
                <li key={`${reminder.kind}-${reminder.at}`}>
                  {fillTemplate(reminder.kind === "email" ? p.reminded : p.chatted, { by: reminder.by || p.someone, when: formatDateTime(reminder.at, "en", IST) })}
                </li>
              ))}
            </ul>
          ) : null}
          <ol className="space-y-2">
            {row.tries.map((attempt, index) => (
              <li key={`${attempt.at}-${index}`} className="rounded-xl bg-subtle px-3 py-2 text-sm">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-medium text-fg">{p.categories[attempt.category] ?? attempt.category}</span>
                  <span className="text-xs text-muted">
                    {[
                      p.kinds[attempt.kind],
                      formatDateTime(attempt.at, "en", IST),
                      attempt.provider ? (p.gateways[attempt.provider as keyof typeof p.gateways] ?? attempt.provider) : null,
                      attempt.method ? (p.methods[attempt.method as keyof typeof p.methods] ?? attempt.method) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </p>
                {attempt.reason ? <p className="mt-0.5 text-fg/85">{attempt.reason}</p> : null}
                {attempt.code || attempt.source ? (
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    {[attempt.code ? fillTemplate(p.code, { code: attempt.code }) : null, attempt.source ? fillTemplate(p.blames, { source: attempt.source }) : null].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {canRemind ? (
              <button
                type="button"
                onClick={() => void remind()}
                disabled={sending}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg hover:border-accent-ink/50 disabled:opacity-60"
              >
                {sending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mail className="size-4 text-accent-ink" aria-hidden />}
                {sending ? p.reminding : p.remind}
              </button>
            ) : null}
            {chat ? (
              <a
                href={chat}
                onClick={chatted}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg hover:border-brand-whatsapp"
              >
                <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
                {p.whatsapp}
              </a>
            ) : null}
            {chat ? (
              <div role="group" aria-label={p.chatLanguage} className="inline-flex h-9 items-center rounded-full border border-border bg-surface p-0.5">
                {LANGUAGES.map((language) => (
                  <button
                    key={language}
                    type="button"
                    lang={language}
                    aria-pressed={chatLanguage === language}
                    aria-label={p.languages[language]}
                    title={p.languages[language]}
                    onClick={() => setChatLanguage(language)}
                    className={cn(
                      "h-full min-w-9 rounded-full px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      chatLanguage === language ? "bg-brand-whatsapp text-white" : "text-muted hover:text-fg",
                    )}
                  >
                    {p.languageShort[language]}
                  </button>
                ))}
              </div>
            ) : null}
            {row.bookingId ? (
              <Link href={`/dashboard/booking/?id=${row.bookingId}`} className="inline-flex h-9 items-center rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg hover:border-accent-ink/50">
                {p.openBooking}
              </Link>
            ) : null}
            <Link
              href={`/dashboard/client/?email=${encodeURIComponent(row.email)}`}
              className="inline-flex h-9 items-center rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-fg hover:border-accent-ink/50"
            >
              {p.openClient}
            </Link>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/**
 * "Came back 17 Dec, 3:10 pm · 2 visits since · from the reminder email · on
 * the site now": they opened the website again after their last failed try.
 * Opens their journey (inside Insights' provider).
 */
function CameBack({ back, name }: { back: PaymentComeback; name: string }) {
  const { content } = useDashboard();
  const p = content.insights.payments;
  const openJourney = useOpenJourney();
  const [now] = useState(() => Date.now());
  const live = isLive(back.seenAt, now);
  const origin = comebackOrigin(back, { reminder: p.fromReminder, direct: content.insights.direct, other: content.insights.other, unknown: content.insights.unknown });
  const text = [
    fillTemplate(p.cameBack, { when: formatDateTime(back.at, "en", IST) }),
    back.visits === 1 ? p.visitSince : fillTemplate(p.visitsSince, { count: count(back.visits) }),
    origin ? fillTemplate(p.fromWhere, { where: origin }) : null,
    live ? p.onSiteNow : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      {live ? <LiveDot className="size-2.5" /> : <span aria-hidden className="size-2 shrink-0 rounded-full bg-emerald-500" />}
      <span className="min-w-0">{text}</span>
    </>
  );
  const style = "mx-4 mb-3 flex items-center gap-2 text-left text-xs font-medium text-emerald-700 dark:text-emerald-300";
  return openJourney ? (
    <button
      type="button"
      onClick={() => openJourney({ visit: back.visit })}
      aria-label={`${text}. ${fillTemplate(p.cameBackLabel, { name })}`}
      className={cn(style, "rounded-md hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent")}
    >
      {body}
    </button>
  ) : (
    <p className={style}>{body}</p>
  );
}
