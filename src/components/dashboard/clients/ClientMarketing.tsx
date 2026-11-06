"use client";

import { ChevronRight, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadClientCampaigns, loadSubscriber, setSubscription } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientCampaign, Subscriber } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

/**
 * Owners, on a client's page: whether they get marketing emails, how that
 * last changed, and a switch (subscribe someone only when they agreed; their
 * booking emails go either way). Then the campaigns they got, each opening
 * the campaign with their own copy of the email.
 */
export function ClientMarketing({ email, name }: { email: string; name: string }) {
  const { content } = useDashboard();
  const m = content.clients.marketing;
  const toast = useToast();
  const [row, setRow] = useState<Subscriber | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<ClientCampaign[]>([]);

  useEffect(() => {
    let active = true;
    loadSubscriber(email).then(
      (found) => active && setRow(found),
      () => active && setRow(null),
    );
    // Without the list (an error, or not deployed yet) the panel shows as before.
    loadClientCampaigns(email).then(
      (rows) => active && setGot(rows),
      () => active && setGot([]),
    );
    return () => {
      active = false;
    };
  }, [email]);

  if (row === undefined) return null;
  const on = row?.subscribed === true;

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      await setSubscription(email, next);
      setRow({ email, name, locale: row?.locale ?? "en", subscribed: next, changedBy: "team", changedAt: new Date().toISOString() });
      toast({ text: fillTemplate(next ? m.savedOn : m.savedOff, { name }) });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={m.title} text={m.text}>
      <div className="mt-3 flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className={cn("block text-sm font-semibold", on ? "text-emerald-700 dark:text-emerald-300" : "text-muted")}>{on ? m.on : m.off}</span>
          {row ? (
            <span className="block text-xs text-muted">
              {m.how[row.changedBy]} · {formatDateTime(row.changedAt, "en", IST)}
            </span>
          ) : null}
        </span>
        <Switch checked={on} disabled={busy} onChange={(next) => void toggle(next)} label={fillTemplate(m.switch, { name })} />
      </div>
      {got.length > 0 ? (
        <>
          <h3 className="mt-5 text-sm font-semibold text-fg">{fillTemplate(m.got, { count: got.length })}</h3>
          <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border">
            {got.map(({ send, campaign }) => (
              <li key={campaign.id}>
                <Link
                  href={`/dashboard/campaign/?id=${campaign.id}&to=${encodeURIComponent(send.email)}`}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none"
                >
                  <Mail className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{campaign.subject.trim() || content.campaigns.untitled}</span>
                    <span className={cn("block text-xs", send.status === "failed" ? "text-rose-700 dark:text-rose-300" : "text-muted")}>
                      {send.sentAt ? fillTemplate(m.sentAt, { time: formatDateTime(send.sentAt, "en", IST) }) : m.sends[send.status === "sending" ? "queued" : send.status]}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Panel>
  );
}
