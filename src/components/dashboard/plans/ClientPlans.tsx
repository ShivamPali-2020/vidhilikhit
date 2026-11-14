"use client";

import { ChevronRight, Crown, Gift } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { loadClientSubscriptions } from "@/lib/dashboard/subscriptions-data";
import { creditsLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientSubscription } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";
import { stateOf, STATE_CLASS } from "./plan-words";
import { PlanBadge } from "./PlanBadge";

/**
 * The Plans panel on a client's page: their subscriptions (running first),
 * each with its plan, where it stands and credits left, opening the plan;
 * and, for owners, **Give a plan**. Loaded straight from Supabase.
 */
export function ClientPlans({ email }: { email: string }) {
  const { content, isOwner } = useDashboard();
  const d = content.clientPlans;
  const p = content.plans;
  const [plans, setPlans] = useState<ClientSubscription[] | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    loadClientSubscriptions(email).then(
      (rows) => active && setPlans(rows),
      () => active && setPlans([]),
    );
    return () => {
      active = false;
    };
  }, [email]);

  const sorted = plans ? [...plans].sort((a, b) => Number(subscriptionState(b, now) === "active" || subscriptionState(b, now) === "ending") - Number(subscriptionState(a, now) === "active" || subscriptionState(a, now) === "ending")) : [];

  return (
    <Panel
      title={d.title}
      actions={
        isOwner ? (
          <Link href={`/dashboard/subscription/new/?email=${encodeURIComponent(email)}`} className={cn(buttonClasses({ variant: "ghost" }), "h-9 px-3")}>
            <Gift className="size-4" aria-hidden />
            {d.give}
          </Link>
        ) : undefined
      }
    >
      {plans === null ? (
        <p className="text-sm text-muted">{p.loading}</p>
      ) : plans.length === 0 ? (
        <p className="text-sm text-muted">{d.none}</p>
      ) : (
        <ul className="-my-1 divide-y divide-border">
          {sorted.map((plan) => {
            const { state, text } = stateOf(plan, now, p);
            return (
              <li key={plan.id}>
                <Link href={`/dashboard/subscription/?id=${plan.id}`} className="group flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <Crown className="size-5 shrink-0 text-accent-ink" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <PlanBadge name={plan.plan.name.en} faded={state === "ended" || state === "cancelled"} />
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATE_CLASS[state])}>{text}</span>
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{fillTemplate(p.left, { left: creditsLeft(plan.lines), total: plan.lines.reduce((sum, line) => sum + line.total, 0) })}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
