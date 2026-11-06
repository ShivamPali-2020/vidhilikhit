"use client";

import { AlertTriangle, CheckCircle2, Loader2, MailQuestion, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { fillTemplate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DeliveryEventKind, EmailDeliveryResponse, TestCampaignResponse } from "@/types";
import type { DashboardContent } from "../dashboard.schema";

type Labels = DashboardContent["campaigns"]["editor"]["delivery"];

/** How often the log is read, and for how long, before "Check again". */
const EVERY_MS = 5000;
const FOR_MS = 90_000;
/** Events after which nothing more will happen to the email. */
const FINAL: readonly DeliveryEventKind[] = ["delivered", "bounced", "blocked", "spam", "invalid", "error", "opened"];
/** Events that mean it didn't reach the inbox. */
const BAD: readonly DeliveryEventKind[] = ["bounced", "blocked", "spam", "invalid", "error"];
const IST = "Asia/Kolkata";

type Log = { status: "reading" } | { status: "unreadable" } | { status: "read"; events: EmailDeliveryResponse["events"]; done: boolean };

/**
 * After "Send me a test": which sender it went from and to whom, then the
 * email service's own log for it (Brevo: accepted, delivered, delayed,
 * bounced or blocked, with the receiving server's reason), read every few
 * seconds until it settles. For finding out why a test "sent" never arrived.
 */
export function TestDelivery({ sent, token, labels: d }: { sent: TestCampaignResponse; token: string; labels: Labels }) {
  const [log, setLog] = useState<Log>({ status: "reading" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    const id = sent.messageId;
    if (!id) return;
    let active = true;
    let timer = 0;
    const started = Date.now();
    const read = async () => {
      try {
        const { events } = await api.emailDelivery(id, token);
        if (!active) return;
        const settled = events.some((event) => FINAL.includes(event.kind));
        const done = settled || Date.now() - started > FOR_MS;
        setLog({ status: "read", events, done });
        if (!done) timer = window.setTimeout(read, EVERY_MS);
      } catch {
        if (active) setLog({ status: "unreadable" });
      }
    };
    timer = window.setTimeout(read, round === 0 ? 3000 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sent.messageId, token, round]);

  const events = log.status === "read" ? log.events : [];
  const latest = events.at(-1) ?? null;
  const bad = latest !== null && BAD.includes(latest.kind);
  const reading = sent.messageId !== null && (log.status === "reading" || (log.status === "read" && !log.done));
  const summary =
    !sent.messageId
      ? d.noId
      : log.status === "unreadable"
        ? d.unreadable
        : latest
          ? fillTemplate(d.says[latest.kind], { to: sent.to, reason: latest.reason ?? d.noReason })
          : log.status === "read" && log.done
            ? d.notYet
            : d.waiting;

  return (
    <div role="status" className={cn("rounded-2xl border p-4", bad ? "border-rose-600/30 bg-rose-600/[0.05]" : "border-border bg-subtle/50")}>
      <div className="flex items-start gap-3">
        {reading ? (
          <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-accent-ink" aria-hidden />
        ) : bad ? (
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose-700 dark:text-rose-300" aria-hidden />
        ) : latest?.kind === "delivered" || latest?.kind === "opened" ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />
        ) : (
          <MailQuestion className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">{d.title}</p>
          <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">{fillTemplate(d.fromTo, { from: sent.from, to: sent.to })}</p>
          <p className={cn("mt-2 text-sm", bad ? "text-rose-800 dark:text-rose-200" : "text-fg")}>{summary}</p>
          {events.length > 0 ? (
            <ol className="mt-2 flex flex-wrap gap-1.5">
              {events.map((event, index) => (
                <li key={`${event.kind}-${index}`} className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-medium text-muted">
                  {d.kinds[event.kind]} · {formatTime(event.at, "en", IST)}
                </li>
              ))}
            </ol>
          ) : null}
          {bad || latest?.kind === "delivered" || (log.status === "read" && log.done && !latest) ? <p className="mt-2 text-xs text-muted">{fillTemplate(d.senderHint, { from: sent.from })}</p> : null}
          {sent.messageId && !reading ? (
            <button
              type="button"
              onClick={() => {
                setLog({ status: "reading" });
                setRound((count) => count + 1);
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-ink hover:underline">
              <RotateCw className="size-3.5" aria-hidden />
              {d.checkAgain}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
