"use client";

import { ArrowLeft, Loader2, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { ApiError, api } from "@/lib/api/client";
import { comboRefund } from "@/lib/combos/combo";
import { fillTemplate, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking } from "@/types";
import type { ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { dotted, Notice } from "./parts";
import { ChoiceChips, Switch } from "./ui/controls";

type Choice = "full" | "part" | "none";

const dangerButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-rose-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60";

/** The backend's refusal in words. */
const problemText = (error: unknown, labels: DashboardContent["booking"]["refund"]["errors"], generic: string) =>
  error instanceof ApiError && error.code in labels ? labels[error.code as keyof typeof labels] : generic;

/**
 * Owners: money back on a booking's charged online payment, asking how much
 * (all that's left, a part, or - when cancelling - nothing), a note for the
 * client, and whether to email them. In `cancel` mode the session is
 * cancelled too (a confirmed one still to come). The backend checks the
 * amount again against what's left after earlier refunds. When the gateway
 * refuses it, the refund is to send by hand instead (and the page says so).
 */
export function RefundPanel({
  booking,
  paidPaise,
  leftPaise,
  mode,
  onDone,
  onBack,
}: {
  booking: DashboardBooking;
  /** What the client paid online. */
  paidPaise: number;
  /** What's left to refund (pending refunds count as gone). */
  leftPaise: number;
  mode: "refund" | "cancel";
  onDone: (result: ActionResult) => void;
  onBack: () => void;
}) {
  const { token, content } = useDashboard();
  const r = content.booking.refund;
  const ids = { amount: useId(), note: useId(), notify: useId() };
  const [choice, setChoice] = useState<Choice>("full");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const partPaise = Math.round(Number(amount) * 100);
  const refundPaise = choice === "full" ? leftPaise : choice === "none" ? 0 : partPaise;
  const partProblem =
    choice !== "part" ? null : !(partPaise >= 100) ? r.tooLittle : partPaise > leftPaise ? fillTemplate(r.tooMuch, { amount: formatPaise(leftPaise, "en") }) : null;
  const left = formatPaise(leftPaise, "en");
  const refunded = paidPaise - leftPaise;
  const money = formatPaise(refundPaise, "en");

  const choices: { value: Choice; label: string }[] = [
    { value: "full", label: fillTemplate(r.full, { amount: left }) },
    { value: "part", label: r.part },
    ...(mode === "cancel" ? [{ value: "none" as const, label: r.none }] : []),
  ];

  const submit = async () => {
    setTried(true);
    if (partProblem) return;
    setBusy(true);
    setProblem(null);
    try {
      const result = await api.refundBooking(booking.id, { amountPaise: refundPaise, cancel: mode === "cancel", note: note.trim() || undefined, notify }, token);
      // The gateway refused it: it's now to send by hand (the card at the top of the page).
      if (result.refund === "by_hand") {
        onDone({ text: fillTemplate(mode === "refund" ? r.doneByHand : r.doneCancelByHand, { amount: money }), error: true });
        return;
      }
      onDone({
        text: mode === "refund" ? fillTemplate(r.done, { amount: money }) : refundPaise > 0 ? fillTemplate(r.doneCancel, { amount: money }) : r.doneCancelNone,
        error: false,
      });
    } catch (error) {
      setProblem(problemText(error, r.errors, content.booking.errors.generic));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
      <div>
        <p className="flex items-center gap-2 font-semibold text-fg">
          <RotateCcw className="size-4 text-rose-700 dark:text-rose-300" aria-hidden />
          {mode === "cancel" ? r.cancelTitle : fillTemplate(r.title, { name: booking.contactName })}
        </p>
        <p className="mt-1 text-sm text-muted">
          {dotted(fillTemplate(r.paid, { amount: formatPaise(paidPaise, "en") }), refunded > 0 ? fillTemplate(r.already, { amount: formatPaise(refunded, "en") }) : null)}
        </p>
        {mode === "cancel" ? <p className="mt-2 text-sm text-fg">{r.cancelText}</p> : null}
      </div>

      <div>
        <p className={labelClass}>{r.howMuch}</p>
        <ChoiceChips label={r.howMuch} value={choice} onChange={setChoice} choices={choices} className="mt-2" />
      </div>

      {booking.combo && booking.combo.consultations > 1 ? (
        // A combo: what was paid, split evenly by consultation, for the ones not done.
        <div>
          <p className={labelClass}>{r.comboSplit}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {Array.from({ length: booking.combo.consultations - 1 }, (_, index) => index + 1).map((count) => {
              const suggested = comboRefund(paidPaise, booking.combo?.consultations ?? 1, count, leftPaise);
              const picked = choice === "part" && partPaise === suggested;
              return suggested > 0 ? (
                <button
                  key={count}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => {
                    setChoice("part");
                    setAmount(String(suggested / 100));
                  }}
                  className={cn(
                    "h-9 rounded-full border px-3 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    picked ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                  )}
                >
                  {fillTemplate(r.comboChip, { count, amount: formatPaise(suggested, "en") })}
                </button>
              ) : null;
            })}
          </div>
        </div>
      ) : null}

      {choice === "part" ? (
        <div className="max-w-xs">
          <label htmlFor={ids.amount} className={labelClass}>
            {r.amount}
          </label>
          <input
            id={ids.amount}
            type="number"
            inputMode="decimal"
            min={1}
            max={leftPaise / 100}
            step="any"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={(tried && Boolean(partProblem)) || undefined}
            className={cn(fieldClass, "mt-1.5 tabular-nums")}
          />
          {tried && partProblem ? (
            <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{partProblem}</p>
          ) : (
            <p className={hintClass}>{fillTemplate(r.amountHint, { amount: left })}</p>
          )}
        </div>
      ) : null}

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
          <p id={ids.notify} className="text-sm font-medium text-fg">
            {r.notify}
          </p>
          <p className="text-xs text-muted">{r.notifyHint}</p>
        </div>
        <Switch checked={notify} onChange={setNotify} label={r.notify} />
      </div>

      {refundPaise > 0 ? <p className="text-xs text-muted">{r.timing}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={submit} className={dangerButton}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {busy
            ? content.booking.actions.working
            : mode === "refund"
              ? fillTemplate(r.confirmRefund, { amount: choice === "part" && partProblem ? "…" : money })
              : choice === "none"
                ? r.confirmCancelNone
                : fillTemplate(r.confirmCancel, { amount: choice === "part" && partProblem ? "…" : money })}
        </button>
        <Button variant="ghost" disabled={busy} onClick={onBack}>
          <ArrowLeft className="size-4" aria-hidden />
          {content.booking.actions.back}
        </Button>
      </div>

      {problem ? <Notice text={problem} error /> : null}
    </div>
  );
}
