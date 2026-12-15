"use client";

import { ArrowLeft, HandCoins, Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { istDateOf } from "@/lib/calendar/calendar";
import { fillTemplate, formatPaise } from "@/lib/format";
import { cleanRefundDay, maxEditPaise, REFUND_MIN_PAISE, REFUND_VIAS, type RefundSums } from "@/lib/payments/refunds";
import { cn } from "@/lib/utils/cn";
import type { DashboardRefund, RefundVia } from "@/types";
import type { ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { dotted, Notice } from "./parts";
import { ChoiceChips, Switch } from "./ui/controls";

type Labels = DashboardContent["refunds"];
type Amount = "all" | "owed" | "part";

/** The backend's refusal in words. */
export const refundProblemText = (error: unknown, labels: Labels["errors"], generic: string) =>
  error instanceof ApiError && error.code in labels ? labels[error.code as keyof typeof labels] : generic;

/** Rupees as typed ("1500", "1499.50") in paise; NaN when it isn't a number. */
const paiseOf = (typed: string) => Math.round(Number(typed) * 100);

/**
 * Owners: a refund sent by hand (on the gateway's own dashboard, or by UPI,
 * bank transfer or cash), recorded on a booking or a plan
 * (docs/booking-payments/SKILL.md → Refunds by hand). It asks how much (all
 * that can go back, what's owed, or another amount), how it went back, its
 * reference, the day it was sent (today or earlier), a note for the client,
 * and whether to tell them; on a running plan, whether to cancel it too.
 * `editing` corrects one already recorded (the client isn't told unless
 * asked); `replaces` marks a gateway refund stuck on its way as done by hand
 * (its whole amount). The backend checks everything again.
 */
export function RefundByHandPanel({
  target,
  paidPaise,
  sums,
  editing,
  replaces,
  defaultVia = "upi",
  canCancelPlan = false,
  onDone,
  onBack,
}: {
  /** Where it's recorded: a booking or a plan (or credit pack). */
  target: { kind: "booking" | "plan"; id: string };
  /** What was paid for it. */
  paidPaise: number;
  /** Its refunds so far (`refundSums`). */
  sums: RefundSums;
  /** A refund by hand to correct (else a new one). */
  editing?: DashboardRefund;
  /** A gateway refund stuck on its way, marked done by hand instead. */
  replaces?: DashboardRefund;
  /** How it most likely went back (the gateway's dashboard, for an online payment). */
  defaultVia?: RefundVia;
  /** A plan still running: offer to cancel it with the refund. */
  canCancelPlan?: boolean;
  onDone: (result: ActionResult) => void;
  onBack: () => void;
}) {
  const { token, content } = useDashboard();
  const r = content.refunds;
  const ids = { amount: useId(), reference: useId(), day: useId(), note: useId() };
  const [today] = useState(() => istDateOf(Date.now()));

  // A new refund offers all that can go back, what's owed (when it's less), or another amount.
  const most = editing ? maxEditPaise(sums, editing.amountPaise) : sums.canRefundPaise;
  const owedShown = !editing && !replaces && sums.owedPaise > 0;
  const [choice, setChoice] = useState<Amount>(editing ? "part" : owedShown ? "owed" : "all");
  const [typed, setTyped] = useState(editing ? String(editing.amountPaise / 100) : "");
  const [via, setVia] = useState<RefundVia>(editing?.via ?? (replaces ? "gateway" : defaultVia));
  const [reference, setReference] = useState(editing?.reference ?? "");
  const [day, setDay] = useState(editing?.refundedOn ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [notify, setNotify] = useState(!editing);
  const [cancelPlan, setCancelPlan] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const amountPaise = replaces ? replaces.amountPaise : choice === "all" ? sums.canRefundPaise : choice === "owed" ? sums.owedPaise : paiseOf(typed);
  const amountProblem =
    replaces || choice !== "part"
      ? null
      : !(amountPaise >= REFUND_MIN_PAISE)
        ? r.tooLittle
        : amountPaise > most
          ? fillTemplate(r.tooMuch, { amount: formatPaise(most, "en") })
          : null;
  const dayProblem = cleanRefundDay(day, today) ? null : r.badDay;
  const money = amountProblem ? "…" : formatPaise(amountPaise, "en");

  const choices: { value: Amount; label: string }[] = [
    ...(owedShown ? [{ value: "owed" as const, label: fillTemplate(r.owed, { amount: formatPaise(sums.owedPaise, "en") }) }] : []),
    // All that can go back, when that's more than what's owed.
    ...(owedShown && sums.owedPaise >= sums.canRefundPaise ? [] : [{ value: "all" as const, label: fillTemplate(r.all, { amount: formatPaise(sums.canRefundPaise, "en") }) }]),
    { value: "part", label: r.part },
  ];

  const submit = async () => {
    setTried(true);
    if (amountProblem || dayProblem) return;
    setBusy(true);
    setProblem(null);
    const body = {
      amountPaise,
      via,
      ...(reference.trim() ? { reference: reference.trim() } : {}),
      refundedOn: day,
      ...(note.trim() ? { note: note.trim() } : {}),
      notify,
    };
    try {
      if (editing) {
        await api.editRefundByHand(editing.id, body, token);
        onDone({ text: r.edited, error: false });
        return;
      }
      if (target.kind === "plan") {
        await api.refundPlanByHand(target.id, { ...body, ...(canCancelPlan && cancelPlan ? { cancelPlan: true } : {}) }, token);
      } else {
        await api.refundByHand(target.id, { ...body, ...(replaces ? { replaces: replaces.id } : {}) }, token);
      }
      onDone({ text: fillTemplate(canCancelPlan && cancelPlan ? r.donePlanCancelled : r.done, { amount: formatPaise(amountPaise, "en") }), error: false });
    } catch (error) {
      setProblem(refundProblemText(error, r.errors, content.booking.errors.generic));
      setBusy(false);
    }
  };

  const given = sums.givenPaise - (editing?.amountPaise ?? 0);

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-600/25 bg-emerald-600/[0.05] p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold text-fg">
          <HandCoins className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden />
          {editing ? r.editTitle : replaces ? r.doneTitle : r.title}
        </p>
        <p className="mt-1 text-sm text-muted">
          {dotted(
            fillTemplate(r.paid, { amount: formatPaise(paidPaise, "en") }),
            given > 0 ? fillTemplate(r.already, { amount: formatPaise(given, "en") }) : null,
            sums.owedPaise > 0 ? fillTemplate(r.owedNow, { amount: formatPaise(sums.owedPaise, "en") }) : null,
          )}
        </p>
        {editing ? null : <p className="mt-2 text-sm text-fg">{replaces ? r.doneText : r.text}</p>}
      </div>

      {replaces ? null : (
        <div>
          <p className={labelClass}>{r.howMuch}</p>
          {editing ? null : <ChoiceChips label={r.howMuch} value={choice} onChange={setChoice} choices={choices} className="mt-2" />}
          {choice === "part" ? (
            <div className={cn("max-w-xs", editing ? "mt-1.5" : "mt-3")}>
              <label htmlFor={ids.amount} className={editing ? "sr-only" : labelClass}>
                {r.amount}
              </label>
              <input
                id={ids.amount}
                type="number"
                inputMode="decimal"
                min={1}
                max={most / 100}
                step="any"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                aria-invalid={(tried && Boolean(amountProblem)) || undefined}
                className={cn(fieldClass, "mt-1.5 tabular-nums")}
              />
              {tried && amountProblem ? (
                <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{amountProblem}</p>
              ) : (
                <p className={hintClass}>{fillTemplate(r.amountHint, { amount: formatPaise(most, "en") })}</p>
              )}
            </div>
          ) : null}
        </div>
      )}

      <div>
        <p className={labelClass}>{r.via}</p>
        <ChoiceChips label={r.via} value={via} onChange={setVia} choices={REFUND_VIAS.map((value) => ({ value, label: r.vias[value] }))} className="mt-2" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.reference} className={labelClass}>
            {r.reference}
          </label>
          <input
            id={ids.reference}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            maxLength={100}
            autoComplete="off"
            className={cn(fieldClass, "mt-1.5 font-mono text-sm")}
          />
          <p className={hintClass}>{r.referenceHint}</p>
        </div>
        <div>
          <label htmlFor={ids.day} className={labelClass}>
            {r.day}
          </label>
          <input
            id={ids.day}
            type="date"
            value={day}
            min="2025-01-01"
            max={today}
            onChange={(event) => setDay(event.target.value)}
            aria-invalid={(tried && Boolean(dayProblem)) || undefined}
            className={cn(fieldClass, "mt-1.5 tabular-nums")}
          />
          {tried && dayProblem ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{dayProblem}</p> : null}
        </div>
      </div>

      <div>
        <label htmlFor={ids.note} className={labelClass}>
          {r.note}
        </label>
        <textarea
          id={ids.note}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={r.notePlaceholder}
          maxLength={400}
          rows={2}
          className={cn(fieldClass, "mt-1.5 min-h-20 resize-y")}
        />
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-fg">{r.notify}</p>
          <p className="text-xs text-muted">{editing ? r.notifyEditHint : r.notifyHint}</p>
        </div>
        <Switch checked={notify} onChange={setNotify} label={r.notify} />
      </div>

      {canCancelPlan && !editing ? (
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-fg">{r.cancelPlan}</p>
            <p className="text-xs text-muted">{r.cancelPlanHint}</p>
          </div>
          <Switch checked={cancelPlan} onChange={setCancelPlan} label={r.cancelPlan} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={submit}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <HandCoins className="size-4" aria-hidden />}
          {busy ? r.saving : editing ? r.saveEdit : fillTemplate(r.save, { amount: money })}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden />
          {r.back}
        </Button>
      </div>

      {problem ? <Notice text={problem} error /> : null}
    </div>
  );
}
