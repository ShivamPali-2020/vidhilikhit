import { FAILING_GAP_MS, urgentAlerts } from "../../../../src/lib/insights/urgent.ts";
import type { UrgentAlert, UrgentFacts } from "../../../../src/types/urgent.ts";
import { formatWhen } from "../emails/booking-emails.ts";
import type { PushMessage } from "../push/push.ts";
import { urgentPushCopy } from "../push/push-copy.ts";
import type { createDb } from "../supabase.ts";

type Db = ReturnType<typeof createDb>;
type UrgentPush = { configured: boolean; toUrgentMessage: (message: PushMessage) => Promise<void> };

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
const timeOf = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const dayOf = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** The words and page of one urgent push (English: the dashboard's language). */
export const urgentMessage = (alert: UrgentAlert, gatewayName: (id: string) => string, serviceName: (slug: string) => string): PushMessage => {
  const words = urgentPushCopy[alert.kind];
  const tag = `urgent-${alert.kind}-${alert.key}`;
  if (alert.kind === "failing") {
    const values = { gateway: gatewayName(alert.gateway), failed: alert.failed, people: alert.people };
    return { title: fill(words.title, values), body: fill(words.body, values), url: "/dashboard/insights/?tab=payments&period=month", tag };
  }
  if (alert.kind === "expiring") {
    const values = { name: alert.name, service: serviceName(alert.service), when: formatWhen(alert.startsAt, "en"), deadline: timeOf(alert.confirmBy) };
    return { title: fill(words.title, values), body: fill(words.body, values), url: `/dashboard/booking/?id=${encodeURIComponent(alert.id)}`, tag };
  }
  const values = { days: alert.days, since: dayOf(alert.lastAt) };
  return { title: fill(words.title, values), body: fill(words.body, values), url: "/dashboard/insights/?tab=journey&period=month", tag };
};

/**
 * Insights' urgent pushes (docs/dashboard/SKILL.md → Insights → Urgent
 * pushes). The sweep calls `sendDue()` every 5 minutes: it reads the facts
 * (`insights_urgent()`), lets the rules (`src/lib/insights/urgent.ts`) pick
 * what's due, claims each alert once (`claim_insights_alert`) and pushes it
 * to everyone with Urgent alerts on. Nothing without VAPID keys. Never
 * throws: a push mustn't stop the sweep.
 */
export const createUrgent = (
  db: Db,
  push: UrgentPush,
  names: { gateway: (id: string) => string; service: () => Promise<(slug: string) => string> },
  now: () => number,
) => {
  const sendDue = async (): Promise<number> => {
    if (!push.configured) return 0;
    let sent = 0;
    try {
      const facts = await db.rpc<UrgentFacts>("insights_urgent", {});
      const since = new Date(now() - FAILING_GAP_MS).toISOString();
      const recent = (await db.select<{ key: string }>(`insights_alerts_sent?select=key&kind=eq.failing&sent_at=gt.${encodeURIComponent(since)}`)).map(
        (row) => row.key.split("|")[0] ?? "",
      );
      const alerts = urgentAlerts(facts, now(), recent);
      if (alerts.length === 0) return 0;
      const service = await names.service();
      for (const alert of alerts) {
        if (!(await db.rpc<boolean>("claim_insights_alert", { p_kind: alert.kind, p_key: alert.key }))) continue;
        await push.toUrgentMessage(urgentMessage(alert, names.gateway, service));
        sent += 1;
      }
    } catch (error) {
      console.error("urgent pushes not sent", error);
    }
    return sent;
  };

  return { sendDue };
};
