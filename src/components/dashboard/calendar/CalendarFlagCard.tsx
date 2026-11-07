"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import type { CalendarFlagAction, DashboardBooking } from "@/types";
import type { ActionResult } from "../BookingActions";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";

/**
 * A session whose event was moved or deleted in Google Calendar (read by the
 * sweep). Nothing changed by itself; Siddhesh chooses: move the session to
 * that time too (the client is emailed), put the event back (or make it
 * again, with a new Meet), or leave it.
 */
export function CalendarFlagCard({ booking, onDone }: { booking: DashboardBooking; onDone: (result: ActionResult) => void }) {
  const { token, content } = useDashboard();
  const f = content.calendarFlag;
  const [busy, setBusy] = useState<CalendarFlagAction | null>(null);
  const flag = booking.calendarFlag;
  if (!flag) return null;

  const run = async (action: CalendarFlagAction) => {
    setBusy(action);
    try {
      await api.resolveCalendarFlag(booking.id, action, token);
      onDone({ text: action === "accept" ? f.accepted : action === "restore" ? f.restored : f.dismissed, error: false });
    } catch (error) {
      onDone({ text: error instanceof ApiError ? error.message : content.calendarPage.failed, error: true });
    } finally {
      setBusy(null);
    }
  };
  const when = (instant: string) => formatWeekdayDateTime(instant, "en", IST);
  const spinner = (action: CalendarFlagAction) => (busy === action ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null);

  return (
    <section className="rounded-3xl border border-amber-500/40 bg-amber-500/[0.07] p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-semibold text-fg">{flag.kind === "moved" ? f.movedTitle : f.removedTitle}</h2>
          <p className="mt-1 text-sm text-muted">
            {flag.kind === "moved" ? fillTemplate(f.movedText, { time: when(flag.startsAt), current: when(booking.startsAt) }) : f.removedText}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {flag.kind === "moved" ? (
          <Button disabled={busy !== null} onClick={() => run("accept")} title={f.acceptHint}>
            {spinner("accept")}
            {f.accept}
          </Button>
        ) : null}
        <Button variant={flag.kind === "moved" ? "secondary" : "primary"} disabled={busy !== null} onClick={() => run("restore")} title={flag.kind === "removed" ? f.restoreRemovedHint : undefined}>
          {spinner("restore")}
          {flag.kind === "moved" ? f.restoreMoved : f.restoreRemoved}
        </Button>
        <Button variant="ghost" disabled={busy !== null} onClick={() => run("dismiss")}>
          {spinner("dismiss")}
          {f.dismiss}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">{flag.kind === "moved" ? f.acceptHint : f.restoreRemovedHint}</p>
    </section>
  );
}
