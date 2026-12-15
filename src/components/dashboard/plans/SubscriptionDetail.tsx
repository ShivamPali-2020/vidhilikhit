"use client";

import { CalendarClock, Crown, HandCoins, Loader2, Minus, Plus, RotateCw, User, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { adjustCredits, cancelSubscription, extendSubscription, loadSubscription, setSubscriptionDirectPayment } from "@/lib/dashboard/subscriptions-data";
import { creditsLeft, daysLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { istDate, istMidnight, lastDayOf } from "@/lib/subscriptions/plans";
import { fillTemplate, formatLongDate, formatPaise } from "@/lib/format";
import { REFUND_MIN_PAISE, refundSums } from "@/lib/payments/refunds";
import { cn } from "@/lib/utils/cn";
import type { LineBalance, SubscriptionEvent } from "@/types";
import { ApiError } from "@/lib/api/client";
import { useDashboard } from "../DashboardShell";
import { DirectPaymentDetails } from "../DirectPaymentDetails";
import { RefundByHandPanel } from "../RefundByHandPanel";
import { RefundsList } from "../RefundsList";
import { Ask } from "../ui/Ask";
import { BackLink, Panel } from "../ui/controls";
import { StatusPill } from "../parts";
import { useToast } from "../ui/Toaster";
import { CreditMeter } from "./CreditMeter";
import { lineText, STATE_CLASS } from "./plan-words";
import { PlanBadge } from "./PlanBadge";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadSubscription>>>;
type Load = { status: "loading" } | { status: "error" } | { status: "missing" } | ({ status: "ready" } & Loaded);

/**
 * One client's plan (`/dashboard/subscription/?id=…`): who it's for and where
 * it stands, each line's credits (used, waiting, left) with "Give", "Take
 * back" and "Book with it"; "Change the last day" and, for owners, "Cancel
 * the plan"; the sessions booked with it; and the history of the team's
 * changes. The team can change credits and the last day; only owners see the
 * amount, cancel, and record refunds sent by hand (Refunds: the plan can be
 * cancelled with one). Every change is recorded.
 */
export function SubscriptionDetail({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, isOwner } = useDashboard();
  const d = content.subscription;
  const p = content.plans;
  const toast = useToast();
  const [id, setId] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [adjusting, setAdjusting] = useState<{ lineId: string; sign: 1 | -1 } | null>(null);
  const [extending, setExtending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [now] = useState(() => Date.now());

  const read = useEffectEvent(() => setId(new URLSearchParams(window.location.search).get("id")));
  useEffect(() => {
    const frame = requestAnimationFrame(() => read());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadSubscription(id).then(
      (result) => active && setLoad(result ? { status: "ready", ...result } : { status: "missing" }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const back = <BackLink href="/dashboard/plans/" label={d.back} />;
  const reload = () => setAttempt((value) => value + 1);

  if (load.status !== "ready") {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={reload}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {load.status === "missing" ? d.notFound : d.loading}
          </p>
        )}
      </div>
    );
  }

  const { subscription, events, bookings, directPayment, refunds } = load;
  // Owners: a plan that was paid for can take refunds sent by hand.
  const paidPaise = isOwner && subscription.paidBy !== "free" ? (subscription.amountPaise ?? 0) : 0;
  const sums = refundSums(paidPaise, refunds);
  const refunded = (result: { text: string; error: boolean }) => {
    toast({ text: result.text, ...(result.error ? { tone: "error" as const } : {}) });
    setRefunding(false);
    reload();
  };
  const state = subscriptionState(subscription, now);
  const left = creditsLeft(subscription.lines);
  const days = daysLeft(subscription.endsAt, now);
  const lineName = (line: LineBalance) => lineText({ credits: line.total, services: line.services }, serviceNames, p);

  const bookHref = (line: LineBalance) => {
    const slug = line.services[0] ?? "";
    return `/dashboard/booking/new/?email=${encodeURIComponent(subscription.email)}&service=${encodeURIComponent(slug)}`;
  };

  return (
    <div className="space-y-6">
      {back}

      <section className="relative overflow-hidden rounded-3xl border border-accent-ink/40 bg-surface p-5 sm:p-6">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[radial-gradient(circle,rgb(var(--c-accent)/0.2),transparent_70%)]" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PlanBadge name={subscription.plan.name.en} credits={subscription.kind === "credits"} faded={state === "ended" || state === "cancelled"} />
              {subscription.kind === "credits" ? <span className="rounded-full bg-brand-indigo px-2.5 py-0.5 text-xs font-semibold text-brand-gold">{content.credits.mark}</span> : null}
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATE_CLASS[state])}>
                {state === "active" || state === "ending"
                  ? days === 1
                    ? d.dayLeft
                    : fillTemplate(d.daysLeft, { count: days })
                  : state === "upcoming"
                    ? fillTemplate(p.states.upcoming, { date: formatLongDate(istDate(Date.parse(subscription.startsAt)), "en") })
                    : state === "cancelled"
                      ? fillTemplate(d.cancelledOn, { date: formatLongDate(istDate(now), "en") })
                      : fillTemplate(d.endedOn, { date: formatLongDate(lastDayOf(subscription.endsAt), "en") })}
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-semibold text-fg sm:text-3xl">{subscription.contactName || subscription.email}</h1>
            <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
              <Link href={`/dashboard/client/?email=${encodeURIComponent(subscription.email)}`} className="font-medium text-accent-ink hover:underline">
                {subscription.email}
              </Link>
            </p>
            <p className="mt-3 text-sm text-muted">
              {fillTemplate(d.runs, { start: formatLongDate(istDate(Date.parse(subscription.startsAt)), "en"), end: formatLongDate(lastDayOf(subscription.endsAt), "en") })}
              {" · "}
              {subscription.source === "assigned" ? fillTemplate(d.given, { date: formatLongDate(istDate(Date.parse(subscription.createdAt)), "en"), how: p.paidBy[subscription.paidBy] }) : fillTemplate(d.bought, { date: formatLongDate(istDate(Date.parse(subscription.createdAt)), "en") })}
              {isOwner && subscription.amountPaise ? ` · ${fillTemplate(d.amount, { amount: formatPaise(subscription.amountPaise, "en") })}` : ""}
            </p>
            {subscription.note ? <p className="mt-2 rounded-xl bg-subtle px-3 py-2 text-sm text-fg">{fillTemplate(d.note, { note: subscription.note })}</p> : null}
          </div>
          <Link href={`/dashboard/client/?email=${encodeURIComponent(subscription.email)}`} className={buttonClasses({ variant: "secondary" })}>
            <User className="size-4" aria-hidden />
            {d.client}
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title={d.credits.title} text={d.credits.text}>
        <ul className="space-y-5">
          {subscription.lines.map((line) => (
            <li key={line.id} className="space-y-3">
              <CreditMeter line={line} label={lineName(line)} left={d.credits.left} of={fillTemplate(d.credits.of, { total: line.total })} />
              <div className="flex flex-wrap items-center gap-2">
                {[
                  [line.used, d.credits.used],
                  [line.waiting, d.credits.waiting],
                  [line.adjusted, d.credits.changed],
                ].map(([count, label], index) =>
                  Number(count) !== 0 ? (
                    <span key={index} className="rounded-full bg-subtle px-2.5 py-0.5 text-xs text-muted">
                      {fillTemplate(String(label), { count: Math.abs(Number(count)) })}
                    </span>
                  ) : null,
                )}
                <div className="flex w-full flex-wrap items-center justify-end gap-1.5 pt-1 sm:ml-auto sm:w-auto sm:pt-0">
                  <button
                    type="button"
                    onClick={() => setAdjusting({ lineId: line.id, sign: 1 })}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    {d.credits.give}
                  </button>
                  <button
                    type="button"
                    disabled={line.left < 1}
                    onClick={() => setAdjusting({ lineId: line.id, sign: -1 })}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                  >
                    <Minus className="size-3.5" aria-hidden />
                    {d.credits.take}
                  </button>
                  {state === "active" || state === "ending" ? (
                    <Link href={bookHref(line)} className="inline-flex h-9 items-center gap-1 rounded-full bg-primary px-3 text-sm font-semibold text-on-primary transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                      <Crown className="size-3.5" aria-hidden />
                      {d.credits.book}
                    </Link>
                  ) : null}
                </div>
              </div>
              <AnimatePresence>
                {adjusting?.lineId === line.id ? (
                  <AdjustForm
                    key="adjust"
                    sign={adjusting.sign}
                    max={adjusting.sign === -1 ? line.left : 50}
                    labels={d.adjust}
                    common={content.common}
                    onClose={() => setAdjusting(null)}
                    onSave={async (credits, note) => {
                      await adjustCredits(subscription.id, line.id, adjusting.sign * credits, note);
                      toast({ text: d.adjust.done });
                      setAdjusting(null);
                      reload();
                    }}
                  />
                ) : null}
              </AnimatePresence>
            </li>
          ))}
        </ul>
        <p className="mt-5 border-t border-border pt-4 text-sm font-semibold text-fg">
          {fillTemplate(p.left, { left, total: subscription.lines.reduce((sum, line) => sum + line.total, 0) })}
        </p>
      </Panel>

      {isOwner && subscription.status === "active" ? (
        <Panel title={d.cancel.button}>
          {cancelling ? (
            <Ask text={d.cancel.ask} yes={d.cancel.yes} no={d.cancel.no} danger onNo={() => setCancelling(false)} onYes={async () => {
              try {
                await cancelSubscription(subscription.id, d.cancel.button);
                toast({ text: d.cancel.done });
                setCancelling(false);
                reload();
              } catch {
                toast({ text: content.common.error, tone: "error" });
              }
            }} />
          ) : (
            <Button variant="ghost" onClick={() => setCancelling(true)}>
              <X className="size-4" aria-hidden />
              {d.cancel.button}
            </Button>
          )}
        </Panel>
      ) : null}
        </div>

        <div className="space-y-6 xl:sticky xl:top-8 xl:self-start">
      <Panel title={d.extend.title}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-muted">
            {fillTemplate(d.runs, { start: formatLongDate(istDate(Date.parse(subscription.startsAt)), "en"), end: formatLongDate(lastDayOf(subscription.endsAt), "en") })}
          </p>
          <Button variant="secondary" onClick={() => setExtending((value) => !value)}>
            <CalendarClock className="size-4" aria-hidden />
            {d.extend.button}
          </Button>
        </div>
        <AnimatePresence>
          {extending ? (
            <ExtendForm
              lastDay={lastDayOf(subscription.endsAt)}
              labels={d.extend}
              common={content.common}
              onClose={() => setExtending(false)}
              onSave={async (lastDate) => {
                await extendSubscription(subscription.id, new Date(istMidnight(lastDate) + 86_400_000).toISOString(), d.extend.title);
                toast({ text: d.extend.done });
                setExtending(false);
                reload();
              }}
            />
          ) : null}
        </AnimatePresence>
      </Panel>

      {isOwner && directPayment ? (
        <Panel title={content.directPayment.title}>
          <DirectPaymentDetails
            key={`${subscription.id}-${attempt}`}
            saved={directPayment}
            onSave={({ method, reference }) => setSubscriptionDirectPayment(subscription.id, method, reference)}
            onSaved={reload}
          />
        </Panel>
      ) : null}

      {paidPaise > 0 ? (
        <Panel title={content.refunds.plan.title}>
          {refunds.length === 0 ? (
            <p className="text-sm text-muted">{content.refunds.plan.none}</p>
          ) : (
            <RefundsList refunds={refunds} sums={sums} paidPaise={paidPaise} target={{ kind: "plan", id: subscription.id }} labels={content.booking.payment} onDone={refunded} />
          )}
          {sums.canRefundPaise >= REFUND_MIN_PAISE ? (
            refunding ? (
              <div className="mt-3">
                <RefundByHandPanel
                  target={{ kind: "plan", id: subscription.id }}
                  paidPaise={paidPaise}
                  sums={sums}
                  defaultVia={subscription.paidBy === "online" ? "gateway" : (directPayment?.method ?? "upi")}
                  canCancelPlan={subscription.status === "active"}
                  onDone={refunded}
                  onBack={() => setRefunding(false)}
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">{fillTemplate(content.refunds.plan.left, { amount: formatPaise(sums.canRefundPaise, "en") })}</p>
                <Button variant="secondary" onClick={() => setRefunding(true)}>
                  <HandCoins className="size-4" aria-hidden />
                  {content.refunds.button}
                </Button>
              </div>
            )
          ) : null}
        </Panel>
      ) : null}

      <Panel title={d.bookings.title}>
        {bookings.length === 0 ? (
          <p className="text-sm text-muted">{d.bookings.none}</p>
        ) : (
          <ul className="divide-y divide-border">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <Link href={`/dashboard/booking/?id=${booking.id}`} className="flex items-center gap-3 py-3 transition-colors hover:text-accent-ink">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</span>
                    <span className="block text-xs text-muted">{formatLongDate(istDate(Date.parse(booking.startsAt)), "en")}</span>
                  </span>
                  <StatusPill status={booking.status as never} labels={content.booking.statuses} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={d.history.title}>
        <ol className="space-y-3">
          {events.length === 0 ? <li className="text-sm text-muted">-</li> : null}
          {[...events].reverse().map((event) => (
            <li key={event.id} className="flex gap-3 text-sm">
              <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-accent-ink" />
              <span className="min-w-0">
                <span className="text-fg">{historyText(event, d, serviceNames)}</span>
                <span className="block text-xs text-muted">{formatLongDate(istDate(Date.parse(event.createdAt)), "en")}</span>
                {/* A refund's note is its line of facts (amount, day, how, reference), shown as it is. */}
                {event.note ? <span className="mt-0.5 block text-xs text-muted [overflow-wrap:anywhere]">{REFUND_EVENTS.has(event.kind) ? event.note : `“${event.note}”`}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </Panel>
        </div>
      </div>
    </div>
  );
}

/** History kinds about refunds sent by hand (owners only). */
const REFUND_EVENTS = new Set<SubscriptionEvent["kind"]>(["refunded", "refund_changed", "refund_removed"]);

/** A change in words ("+2 credits on 5 × Career Consultation · Siddhesh"). */
const historyText = (event: SubscriptionEvent, d: ReturnType<typeof useDashboard>["content"]["subscription"], names: Record<string, string>): string => {
  const by = event.byName || d.history.someone;
  const line = event.lineId ? names[event.lineId] ?? event.lineId : "";
  if (event.kind === "granted") return fillTemplate(d.history.granted, { by });
  if (event.kind === "cancelled") return fillTemplate(d.history.cancelled, { by });
  if (event.kind === "payment_details") return fillTemplate(d.history.paymentDetails, { by });
  if (event.kind === "refunded") return fillTemplate(d.history.refunded, { by });
  if (event.kind === "refund_changed") return fillTemplate(d.history.refundChanged, { by });
  if (event.kind === "refund_removed") return fillTemplate(d.history.refundRemoved, { by });
  if (event.kind === "extended") {
    return fillTemplate(d.history.extended, {
      from: event.fromEndsAt ? formatLongDate(lastDayOf(event.fromEndsAt), "en") : "",
      to: event.toEndsAt ? formatLongDate(lastDayOf(event.toEndsAt), "en") : "",
      by,
    });
  }
  const credits = event.credits ?? 0;
  return fillTemplate(credits >= 0 ? d.history.adjustedUp : d.history.adjustedDown, { count: Math.abs(credits), line, by });
};

/** Give or take back credits on a line, with why. */
function AdjustForm({ sign, max, labels, common, onSave, onClose }: { sign: 1 | -1; max: number; labels: ReturnType<typeof useDashboard>["content"]["subscription"]["adjust"]; common: ReturnType<typeof useDashboard>["content"]["common"]; onSave: (credits: number, note: string) => Promise<void>; onClose: () => void }) {
  const [count, setCount] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    if (!note.trim()) return setProblem(labels.noteNeeded);
    setBusy(true);
    setProblem(null);
    try {
      await onSave(count, note.trim());
    } catch (error) {
      setProblem(error instanceof ApiError && error.code === "below_used" ? labels.below : common.error);
      setBusy(false);
    }
  };
  return (
    <m.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="mt-2 space-y-3 rounded-2xl border border-accent-ink/25 bg-accent/[0.05] p-4">
        <p className="font-semibold text-fg">{sign === 1 ? labels.give : labels.take}</p>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">{labels.how}</span>
          <div className="inline-flex items-center rounded-full border border-border bg-surface">
            <button type="button" aria-label="−1" disabled={count <= 1} onClick={() => setCount((value) => value - 1)} className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30">
              <Minus className="size-4" aria-hidden />
            </button>
            <span className="w-8 text-center font-display text-lg font-semibold tabular-nums text-fg">{count}</span>
            <button type="button" aria-label="+1" disabled={count >= max} onClick={() => setCount((value) => value + 1)} className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30">
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="adjust-why" className={labelClass}>
            {labels.why}
          </label>
          <textarea id="adjust-why" value={note} onChange={(event) => setNote(event.target.value)} placeholder={labels.whyHint} rows={2} maxLength={500} className={cn(fieldClass, "min-h-16 resize-y")} />
        </div>
        {problem ? <p className="text-sm text-rose-700 dark:text-rose-300">{problem}</p> : null}
        <div className="flex gap-2">
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {busy ? labels.saving : labels.save}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common.discard}
          </Button>
        </div>
      </div>
    </m.div>
  );
}

/** Change the last day. */
function ExtendForm({ lastDay, labels, common, onSave, onClose }: { lastDay: string; labels: ReturnType<typeof useDashboard>["content"]["subscription"]["extend"]; common: ReturnType<typeof useDashboard>["content"]["common"]; onSave: (lastDate: string) => Promise<void>; onClose: () => void }) {
  const [date, setDate] = useState(lastDay);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await onSave(date);
    } catch (error) {
      setProblem(error instanceof ApiError && error.code === "session_after_end" ? labels.afterSession : error instanceof ApiError && error.code === "bad_end" ? labels.bad : common.error);
      setBusy(false);
    }
  };
  return (
    <m.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="mt-3 space-y-3 rounded-2xl border border-accent-ink/25 bg-accent/[0.05] p-4">
        <div>
          <label htmlFor="extend-date" className={labelClass}>
            {labels.last}
          </label>
          <input id="extend-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
        </div>
        {problem ? <p className="text-sm text-rose-700 dark:text-rose-300">{problem}</p> : null}
        <div className="flex gap-2">
          <Button onClick={() => void save()} disabled={busy || !date}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {busy ? labels.saving : labels.save}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common.discard}
          </Button>
        </div>
      </div>
    </m.div>
  );
}
