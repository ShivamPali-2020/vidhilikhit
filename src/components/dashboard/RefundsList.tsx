"use client";

import { ArrowLeft, HandCoins, Loader2, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { api } from "@/lib/api/client";
import { fillTemplate, formatDate, formatDateTime, formatPaise } from "@/lib/format";
import type { RefundSums } from "@/lib/payments/refunds";
import { cn } from "@/lib/utils/cn";
import type { DashboardPayment, DashboardRefund } from "@/types";
import type { ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { dotted, IST, Notice } from "./parts";
import { RefundByHandPanel, refundProblemText } from "./RefundByHandPanel";

const linkButton =
  "inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60";

/** A refund's state in words: by hand, done, on its way, failed, or still to send by hand. */
const stateOf = (refund: DashboardRefund, labels: DashboardContent["booking"]["payment"], r: DashboardContent["refunds"]) => {
  if (refund.replacedByHand) return r.replaced;
  if (refund.byHand && refund.status === "processed") return r.byHand;
  return labels.refundStatuses[refund.status];
};

/**
 * Owners: a booking's or a plan's refunds, oldest first. A refund sent by
 * hand shows when, how, its reference, who recorded it and the note, with
 * Change (`RefundByHandPanel`) and Remove (asked first: what it covered goes
 * back to be refunded). A gateway refund still on its way can be marked done
 * by hand instead. The refund still to send by hand has its own card
 * (`OwedRefundCard`).
 */
export function RefundsList({
  refunds,
  sums,
  paidPaise,
  target,
  labels,
  onDone,
}: {
  refunds: DashboardRefund[];
  sums: RefundSums;
  paidPaise: number;
  target: { kind: "booking" | "plan"; id: string };
  /** The payment card's words (refund states, "released"). */
  labels: DashboardContent["booking"]["payment"];
  onDone: (result: ActionResult) => void;
}) {
  const { token, content } = useDashboard();
  const r = content.refunds;
  const [open, setOpen] = useState<{ id: string; mode: "change" | "remove" | "done" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const remove = async (refund: DashboardRefund) => {
    setBusy(true);
    setProblem(null);
    try {
      await api.removeRefundByHand(refund.id, token);
      setOpen(null);
      onDone({ text: r.removed, error: false });
    } catch (error) {
      setProblem(refundProblemText(error, r.errors, content.booking.errors.generic));
    } finally {
      setBusy(false);
    }
  };

  const show = (id: string, mode: "change" | "remove" | "done") => {
    setOpen({ id, mode });
    setProblem(null);
  };

  return (
    <ul className="mt-1 divide-y divide-border/70 text-sm">
      {refunds.map((refund) => {
        const done = refund.byHand && refund.status === "processed";
        const stuck = !refund.byHand && refund.status === "pending";
        const here = open?.id === refund.id ? open.mode : null;
        return (
          <li key={refund.id} className="py-2">
            <div className="flex justify-between gap-3">
              <span className="text-muted">
                {done && refund.refundedOn ? fillTemplate(r.sentOn, { date: formatDate(refund.refundedOn, "en") }) : formatDateTime(refund.createdAt, "en", IST)}
                {refund.reason === "released" ? ` · ${labels.released}` : ""}
              </span>
              <span className={cn("text-right", refund.status === "owed" ? "font-semibold text-rose-700 dark:text-rose-300" : "text-fg")}>
                {formatPaise(refund.amountPaise, "en")} · {stateOf(refund, labels, r)}
              </span>
            </div>
            {done ? (
              <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">
                {dotted(
                  refund.via ? r.vias[refund.via] : null,
                  refund.reference ? fillTemplate(r.ref, { reference: refund.reference }) : null,
                  refund.byName ? fillTemplate(r.by, { name: refund.byName }) : null,
                )}
              </p>
            ) : null}
            {done && refund.note ? <p className="mt-0.5 text-xs italic text-muted [overflow-wrap:anywhere]">“{refund.note}”</p> : null}

            {done && here === null ? (
              <div className="mt-1 flex flex-wrap gap-1">
                <button type="button" onClick={() => show(refund.id, "change")} className={cn(linkButton, "text-accent-ink hover:bg-accent/10")}>
                  <Pencil className="size-3.5" aria-hidden />
                  {r.change}
                </button>
                <button type="button" onClick={() => show(refund.id, "remove")} className={cn(linkButton, "text-rose-700 hover:bg-rose-600/10 dark:text-rose-300")}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {r.remove}
                </button>
              </div>
            ) : null}
            {stuck && here === null ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {r.stuck}
                <button type="button" onClick={() => show(refund.id, "done")} className={cn(linkButton, "text-accent-ink hover:bg-accent/10")}>
                  <HandCoins className="size-3.5" aria-hidden />
                  {r.markDone}
                </button>
              </p>
            ) : null}

            {here === "change" || here === "done" ? (
              <div className="mt-2">
                <RefundByHandPanel
                  target={target}
                  paidPaise={paidPaise}
                  sums={sums}
                  {...(here === "change" ? { editing: refund } : { replaces: refund })}
                  onDone={(result) => {
                    setOpen(null);
                    onDone(result);
                  }}
                  onBack={() => setOpen(null)}
                />
              </div>
            ) : null}
            {here === "remove" ? (
              <div className="mt-2 space-y-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-3">
                <p className="text-sm text-fg">{r.removeAsk}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(refund)}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-rose-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                    {busy ? r.saving : r.removeYes}
                  </button>
                  <Button variant="ghost" disabled={busy} onClick={() => setOpen(null)}>
                    {r.keep}
                  </Button>
                </div>
                {problem ? <Notice text={problem} error /> : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Owners: a booking's refund still to send by hand (the gateway refused it),
 * at the top of its page: how much, since when, the gateway's order and
 * payment ids (to find it on the gateway's dashboard), then Mark as refunded
 * (`RefundByHandPanel`, the owed amount first) or Not owed (with why; the
 * client isn't told).
 */
export function OwedRefundCard({
  owed,
  bookingId,
  paidPaise,
  sums,
  payment,
  onDone,
}: {
  owed: DashboardRefund;
  bookingId: string;
  paidPaise: number;
  sums: RefundSums;
  payment: DashboardPayment | null;
  onDone: (result: ActionResult) => void;
}) {
  const { token, content } = useDashboard();
  const r = content.refunds;
  const noteId = useId();
  const [panel, setPanel] = useState<null | "refund" | "not-owed">(null);
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const notOwed = async () => {
    setTried(true);
    if (!why.trim()) return;
    setBusy(true);
    setProblem(null);
    try {
      await api.refundNotOwed(owed.id, { note: why.trim() }, token);
      setPanel(null);
      onDone({ text: r.notOwed.done, error: false });
    } catch (error) {
      setProblem(refundProblemText(error, r.errors, content.booking.errors.generic));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={fillTemplate(r.owedCard.title, { amount: formatPaise(owed.amountPaise, "en") })} className="rounded-2xl border border-rose-600/30 bg-rose-600/[0.06] p-4">
      <p className="flex items-center gap-2 font-semibold text-rose-800 dark:text-rose-200">
        <TriangleAlert className="size-4 shrink-0" aria-hidden />
        {fillTemplate(r.owedCard.title, { amount: formatPaise(owed.amountPaise, "en") })}
      </p>
      <p className="mt-1 text-sm text-fg">{r.owedCard.text}</p>
      <dl className="mt-2 space-y-0.5 text-xs text-muted">
        <div>{fillTemplate(r.owedCard.since, { date: formatDateTime(owed.createdAt, "en", IST) })}</div>
        {payment ? (
          <div className="flex flex-wrap gap-x-1">
            <dt>{r.owedCard.order}:</dt>
            <dd className="select-all font-mono text-fg [overflow-wrap:anywhere]">{payment.providerOrderId}</dd>
          </div>
        ) : null}
        {payment?.providerPaymentId ? (
          <div className="flex flex-wrap gap-x-1">
            <dt>{r.owedCard.payment}:</dt>
            <dd className="select-all font-mono text-fg [overflow-wrap:anywhere]">{payment.providerPaymentId}</dd>
          </div>
        ) : null}
      </dl>

      {panel === null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => setPanel("refund")}>
            <HandCoins className="size-4" aria-hidden />
            {r.button}
          </Button>
          <Button variant="ghost" onClick={() => setPanel("not-owed")}>
            {r.owedCard.notOwed}
          </Button>
        </div>
      ) : null}

      {panel === "refund" ? (
        <div className="mt-3">
          <RefundByHandPanel
            target={{ kind: "booking", id: bookingId }}
            paidPaise={paidPaise}
            sums={sums}
            defaultVia="gateway"
            onDone={(result) => {
              setPanel(null);
              onDone(result);
            }}
            onBack={() => setPanel(null)}
          />
        </div>
      ) : null}

      {panel === "not-owed" ? (
        <div className="mt-3 space-y-3 rounded-2xl border border-border bg-surface p-4">
          <div>
            <p className="font-semibold text-fg">{r.notOwed.title}</p>
            <p className="mt-1 text-sm text-muted">{r.notOwed.text}</p>
          </div>
          <div>
            <label htmlFor={noteId} className={labelClass}>
              {r.notOwed.why}
            </label>
            <textarea
              id={noteId}
              value={why}
              onChange={(event) => setWhy(event.target.value)}
              placeholder={r.notOwed.placeholder}
              maxLength={300}
              rows={2}
              aria-invalid={(tried && !why.trim()) || undefined}
              className={cn(fieldClass, "mt-1.5 min-h-20 resize-y")}
            />
            {tried && !why.trim() ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{r.notOwed.needed}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={notOwed}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? r.saving : r.notOwed.yes}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setPanel(null)}>
              <ArrowLeft className="size-4" aria-hidden />
              {r.back}
            </Button>
          </div>
          {problem ? <Notice text={problem} error /> : null}
        </div>
      ) : null}
    </section>
  );
}
