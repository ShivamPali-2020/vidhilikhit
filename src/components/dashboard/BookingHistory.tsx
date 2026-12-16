import { Ban, Check, X } from "lucide-react";
import { fillTemplate, formatDateTime, formatWeekdayDateTime } from "@/lib/format";
import { historyTone, type HistoryTone } from "@/lib/dashboard/history";
import { cn } from "@/lib/utils/cn";
import type { BookingHistoryEntry } from "@/types";
import type { DashboardContent } from "./dashboard.schema";
import { IST } from "./parts";

type Labels = DashboardContent["booking"]["history"];

/** Kinds whose note is a time: the booking's earlier start or end, or where Google Calendar moved it. */
const TIME_NOTES = new Set(["confirmed_new_time", "rescheduled", "resized", "calendar_moved"]);
/** Kinds whose note is only for the system (a gateway id). */
const QUIET_NOTES = new Set(["payment_authorized", "payment_received", "refund_processed", "refund_failed"]);
/** Kinds whose note is why something failed. */
const REASON_NOTES = new Set(["payment_failed", "capture_failed"]);
/** Kinds whose note is an offer's name (shown in the line itself). */
const OFFER_NOTES = new Set(["offer_applied", "gateway_offer", "gateway_cashback"]);
/** Kinds whose note is a line of facts, shown as it is (refunds by hand: amount, day, how, reference, who; owners only). */
const PLAIN_NOTES = new Set(["refund_owed", "refund_by_hand", "refund_by_hand_changed", "refund_by_hand_removed", "refund_not_owed"]);

/** One step: what happened, with the earlier time or the offer where it helps. */
const stepLine = (entry: BookingHistoryEntry, labels: Labels) => {
  const from = entry.note && TIME_NOTES.has(entry.kind) && !Number.isNaN(Date.parse(entry.note)) ? formatWeekdayDateTime(entry.note, "en", IST) : "";
  return fillTemplate(labels.kinds[entry.kind] ?? labels.other, { from, offer: entry.note ?? labels.unnamedOffer });
};

/** A step's note under its line: the reason for a failure, a note someone wrote, a refund's facts, or nothing. */
const stepNote = (entry: BookingHistoryEntry, labels: Labels) => {
  if (!entry.note || TIME_NOTES.has(entry.kind) || QUIET_NOTES.has(entry.kind) || OFFER_NOTES.has(entry.kind)) return null;
  if (PLAIN_NOTES.has(entry.kind)) return entry.note;
  return REASON_NOTES.has(entry.kind) ? fillTemplate(labels.reason, { reason: entry.note }) : fillTemplate(labels.note, { note: entry.note });
};

const DOT: Record<HistoryTone, string> = {
  failed: "bg-rose-600 text-white dark:bg-rose-500",
  done: "bg-emerald-600 text-white dark:bg-emerald-500",
  ended: "border border-border bg-subtle text-muted",
  step: "bg-accent/20 text-accent-ink",
};

type Step = { id: string; at: string; line: string; note: string | null; tone: HistoryTone };

/**
 * A booking's history as a stepper, oldest first: a marker per step on a
 * line (a tick for steps forward, a cross for failures, a stop sign where
 * the booking or its payment ended, a dot otherwise). A failed step says
 * "Failed" beside its line, with the reason under it in red. The newest step
 * is ringed: where the booking stands now.
 */
export function BookingHistory({ createdAt, madeByTeam, history, labels }: { createdAt: string; madeByTeam: boolean; history: BookingHistoryEntry[]; labels: Labels }) {
  const steps: Step[] = [
    // A booking the team made starts with its own "Booked by the team" step (with its note).
    ...(madeByTeam ? [] : [{ id: "created", at: createdAt, line: labels.created, note: null, tone: "step" as const }]),
    ...history.map((entry) => ({ id: String(entry.id), at: entry.createdAt, line: stepLine(entry, labels), note: stepNote(entry, labels), tone: historyTone(entry.kind) })),
  ];

  return (
    <ol>
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const failed = step.tone === "failed";
        return (
          <li key={step.id} className="relative flex gap-3 pb-5 last:pb-0">
            {/* The line down to the next step. */}
            {last ? null : <span aria-hidden className={cn("absolute bottom-0 left-3 top-7 w-px -translate-x-1/2", failed ? "bg-rose-600/40" : "bg-border")} />}
            <span
              aria-hidden
              className={cn(
                "relative grid size-6 shrink-0 place-items-center rounded-full",
                DOT[step.tone],
                last && (failed ? "ring-4 ring-rose-600/20" : "ring-4 ring-accent/25"),
              )}
            >
              {step.tone === "failed" ? <X className="size-3.5" strokeWidth={3} /> : null}
              {step.tone === "done" ? <Check className="size-3.5" strokeWidth={3} /> : null}
              {step.tone === "ended" ? <Ban className="size-3.5" /> : null}
              {step.tone === "step" ? <span className="size-2 rounded-full bg-accent-ink" /> : null}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className={cn("text-sm text-fg", (last || failed) && "font-semibold")}>
                  {step.line}
                  {failed ? (
                    <span className="ml-2 inline-block rounded-full bg-rose-600/10 px-2 py-px align-middle text-[11px] font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-400/15 dark:text-rose-300">
                      {labels.failed}
                    </span>
                  ) : null}
                </p>
                <time dateTime={step.at} className="shrink-0 text-xs tabular-nums text-muted">
                  {formatDateTime(step.at, "en", IST)}
                </time>
              </div>
              {step.note ? <p className={cn("mt-0.5 text-xs [overflow-wrap:anywhere]", failed ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{step.note}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
