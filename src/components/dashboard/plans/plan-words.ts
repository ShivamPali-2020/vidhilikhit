import { subscriptionState } from "@/lib/subscriptions/credits";
import { istDate, lastDayOf } from "@/lib/subscriptions/plans";
import { fillTemplate, formatLongDate } from "@/lib/format";
import type { PlanLine, PlanValidity, SubscriptionState } from "@/types";
import type { DashboardContent } from "../dashboard.schema";

/** The dashboard's plans words in one place: lengths, lines, states (`dashboard.json` → `plans`). */
type Labels = DashboardContent["plans"];

/** "6 months", "1 month", "30 days". */
export const validityText = (validity: PlanValidity, labels: Labels): string => {
  const words = labels.validity;
  if (validity.unit === "months") return validity.count === 1 ? words.month : fillTemplate(words.months, { count: validity.count });
  return validity.count === 1 ? words.day : fillTemplate(words.days, { count: validity.count });
};

/** "5 × Birth Chart Reading", or a pool: "3 of any: Career, Prasna". */
export const lineText = (line: Pick<PlanLine, "credits" | "services">, names: Record<string, string>, labels: Labels): string => {
  const services = line.services.map((slug) => names[slug] ?? slug);
  return line.services.length > 1
    ? fillTemplate(labels.pool, { count: line.credits, services: services.join(", ") })
    : fillTemplate(labels.line, { count: line.credits, service: services[0] ?? "" });
};

/** "10 consultations" (or "1 consultation"). */
export const consultationsText = (count: number, labels: Labels): string => (count === 1 ? labels.one : fillTemplate(labels.consultations, { count }));

/** A subscription's last day in words: "11 November 2026". */
export const lastDayText = (endsAt: string): string => formatLongDate(lastDayOf(endsAt), "en");

/** A subscription's state now, with words ("Ends 11 November 2026"). */
export const stateOf = (subscription: { status: string; startsAt: string; endsAt: string }, now: number, labels: Labels): { state: SubscriptionState; text: string } => {
  const state = subscriptionState(subscription, now);
  const date = state === "upcoming" ? formatLongDate(istDate(Date.parse(subscription.startsAt)), "en") : lastDayText(subscription.endsAt);
  return { state, text: fillTemplate(labels.states[state], { date }) };
};

/** A state's pill colours. */
export const STATE_CLASS: Record<SubscriptionState, string> = {
  upcoming: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  active: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  ending: "bg-accent/15 text-accent-ink",
  ended: "bg-subtle text-muted",
  cancelled: "bg-subtle text-muted",
};
