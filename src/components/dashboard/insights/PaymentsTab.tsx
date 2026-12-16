"use client";

import { ChevronDown, Loader2, Mail, MessageCircle, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { loadPaymentProblems, noteWhatsAppReminder } from "@/lib/dashboard/insights-data";
import { bucketsOf } from "@/lib/insights/periods";
import { fillSeries, percentOf, whatsappLink } from "@/lib/insights/view";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { PaymentOutcome, PaymentProblemRow, PaymentReminder, PaymentsInsights } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips } from "../ui/controls";
import { LoadMore } from "../ui/LoadMore";
import { useToast } from "../ui/Toaster";
import { BarList, Card, count, SeriesChart, Stat, StatGrid } from "./charts";
import type { TabProps } from "./tabs";

const PAGE = 20;
const FILTERS = ["all", "lost", "open", "recovered", "other"] as const;
type Filter = (typeof FILTERS)[number];

const OUTCOME_CLASS: Record<PaymentOutcome, string> = {
  recovered: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  other: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  open: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  lost: "bg-rose-600/15 text-rose-800 dark:text-rose-200",
};

type List = { key: string; status: "loading" | "ready" | "error"; rows: PaymentProblemRow[]; total: number };

/**
 * Payment problems: failed tries, windows closed without paying and windows
 * that didn't open; what went wrong in plain words; whether they paid in the
 * end (or booked something else); and who had trouble, each with every try
 * (when, how, the gateway's code and words), Send reminder (the email again),
 * a WhatsApp message (noted when opened), every reminder with who and when,
 * and their booking.
 */
export function PaymentsTab({ data, range, serviceNames }: TabProps<PaymentsInsights>) {
  const { content } = useDashboard();
  const w = content.insights;
  const p = w.payments;
  const [filter, setFilter] = useState<Filter>("all");
  const key = `${range.from}|${range.to}|${filter}`;
  const [list, setList] = useState<List>({ key: "", status: "loading", rows: [], total: 0 });
  const [attempt, setAttempt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    loadPaymentProblems(range, filter, PAGE, 0).then(
      (page) => active && setList({ key, status: "ready", rows: page.rows, total: page.total }),
      () => active && setList({ key, status: "error", rows: [], total: 0 }),
    );
    return () => {
      active = false;
    };
  }, [key, range, filter, attempt]);

  const more = () => {
    setLoadingMore(true);
    loadPaymentProblems(range, filter, PAGE, list.rows.length)
      .then(
        (page) => setList((current) => (current.key === key ? { ...current, rows: [...current.rows, ...page.rows], total: page.total } : current)),
        () => undefined,
      )
      .finally(() => setLoadingMore(false));
  };

  const failRate = percentOf(data.now.errors, data.now.errors + data.now.paid);
  const failRateBefore = percentOf(data.before.errors, data.before.errors + data.before.paid);
  const current = list.key === key ? list : null;

  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={p.errors} value={data.now.errors} before={data.before.errors} how={p.errorsHow} upIsGood={false} />
        <Stat label={p.dropped} value={data.now.dropped} before={data.before.dropped} how={p.droppedHow} upIsGood={false} />
        <Stat label={p.notOpened} value={data.now.notOpened} before={data.before.notOpened} how={p.notOpenedHow} upIsGood={false} />
        <Stat label={p.rate} value={failRate} before={failRateBefore} display={fillTemplate(p.rateValue, { percent: failRate })} how={p.rateHow} upIsGood={false} />
      </StatGrid>
      <Card title={p.seriesTitle} how={p.seriesHow}>
        <SeriesChart title={p.seriesTitle} labels={[p.errors, p.dropped, p.notOpened]} rows={fillSeries(data.series, bucketsOf(range), ["errors", "dropped", "notOpened"])} unit={range.unit} />
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={p.outcomesTitle} how={p.outcomesHow}>
          <BarList items={(["recovered", "other", "open", "lost"] as const).map((outcome) => ({ key: outcome, label: p.outcomes[outcome], value: data.outcomes[outcome] ?? 0 }))} />
        </Card>
        <Card title={p.categoriesTitle} how={p.categoriesHow}>
          <BarList items={data.categories.map((item) => ({ key: item.key, label: p.categories[item.key] ?? item.key, value: item.count }))} />
        </Card>
        <Card title={p.gatewaysTitle} how={p.gatewaysHow}>
          <BarList
            items={data.gateways.map((gateway) => ({
              key: gateway.key,
              label: p.gateways[gateway.key as keyof typeof p.gateways] ?? gateway.key,
              value: gateway.errors + gateway.dropped + gateway.notOpened,
              note: [`${p.kinds.error} ${count(gateway.errors)}`, `${p.kinds.dropped} ${count(gateway.dropped)}`, `${p.kinds.not_opened} ${count(gateway.notOpened)}`].join(" · "),
            }))}
          />
        </Card>
        <Card title={p.methodsTitle} how={p.methodsHow}>
          <BarList items={data.methods.map((item) => ({ key: item.key, label: p.methods[item.key as keyof typeof p.methods] ?? item.key, value: item.count }))} />
        </Card>
        <Card title={p.triesTitle} how={p.triesHow}>
          <BarList items={(["one", "two", "more"] as const).map((tries) => ({ key: tries, label: p.tries[tries], value: data.tries[tries] }))} />
        </Card>
      </div>

      <Card title={p.listTitle} how={p.listHow}>
        <ChoiceChips label={p.filter} value={filter} onChange={setFilter} choices={FILTERS.map((value) => ({ value, label: p.filters[value] }))} className="mb-4" />
        {current === null || current.status === "loading" ? (
          <p role="status" className="py-8 text-center text-sm text-muted">
            {w.loading}
          </p>
        ) : current.status === "error" ? (
          <div role="alert" className="py-6 text-center">
            <p className="text-sm text-fg">{w.error}</p>
            <Button variant="secondary" className="mt-3" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {w.retry}
            </Button>
          </div>
        ) : current.rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{p.none}</p>
        ) : (
          <>
            <ul className="space-y-3">
              {current.rows.map((row) => (
                <ProblemRow key={row.bookingId ?? row.orderId} row={row} serviceNames={serviceNames} />
              ))}
            </ul>
            <LoadMore shown={current.rows.length} total={current.total} more={current.rows.length < current.total} loading={loadingMore} onMore={more} />
          </>
        )}
        {data.older > 0 ? <p className="mt-3 text-xs text-muted">{fillTemplate(p.older, { count: count(data.older) })}</p> : null}
      </Card>
    </div>
  );
}

/** One person who had trouble paying: who, for what, how it ended, the reminders sent, and every try underneath. */
function ProblemRow({ row, serviceNames }: { row: PaymentProblemRow; serviceNames: Record<string, string> }) {
  const { content, token, firstName } = useDashboard();
  const toast = useToast();
  const p = content.insights.payments;
  const [open, setOpen] = useState(false);
  const [reminders, setReminders] = useState<PaymentReminder[]>(row.reminders ?? []);
  const [sending, setSending] = useState(false);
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
  const chat = whatsappLink(row.phone, fillTemplate(p.whatsappText, { name: row.name || "", what }));
  const last = row.tries.at(-1);

  return (
    <li className="rounded-2xl border border-border/80 bg-bg/60">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="min-w-0 flex-1 basis-56">
          <span className="block truncate font-semibold text-fg">{name}</span>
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
