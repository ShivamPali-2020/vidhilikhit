"use client";

import { useEffect, useState } from "react";
import { loadSubscriber, setSubscription } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Subscriber } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

/**
 * Owners, on a client's page: whether they get marketing emails, how that
 * last changed, and a switch (subscribe someone only when they agreed; their
 * booking emails go either way).
 */
export function ClientMarketing({ email, name }: { email: string; name: string }) {
  const { content } = useDashboard();
  const m = content.clients.marketing;
  const toast = useToast();
  const [row, setRow] = useState<Subscriber | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadSubscriber(email).then(
      (found) => active && setRow(found),
      () => active && setRow(null),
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
    </Panel>
  );
}
