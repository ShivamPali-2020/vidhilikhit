"use client";

import { ChevronRight, Crown, Gift, Ticket } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { loadClientSubscriptions, loadCreditLinks } from "@/lib/dashboard/subscriptions-data";
import { creditsLeft, subscriptionState } from "@/lib/subscriptions/credits";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientSubscription, CreditLink } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";
import { CreditLinkCard } from "./CreditLinkCard";
import { stateOf, STATE_CLASS } from "./plan-words";
import { PlanBadge } from "./PlanBadge";

/**
 * The Plans panel on a client's page: their subscriptions (running first),
 * each with its plan, where it stands and credits left, opening the plan;
 * for owners, payment links for credits not paid yet (above them); **Give
 * credits** (everyone on the team) and, for owners, **Give a plan**.
 * Loaded straight from Supabase.
 */
export function ClientPlans({ email }: { email: string }) {
  const { content, isOwner } = useDashboard();
  const d = content.clientPlans;
  const p = content.plans;
  const [plans, setPlans] = useState<ClientSubscription[] | null>(null);
  const [links, setLinks] = useState<CreditLink[]>([]);
  const [now] = useState(() => Date.now());
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    loadClientSubscriptions(email).then(
      (rows) => active && setPlans(rows),
      () => active && setPlans([]),
    );
    // Owners only (they hold amounts); the database gives the team none anyway.
    if (isOwner) {
      loadCreditLinks(email).then(
        (rows) => active && setLinks(rows),
        () => active && setLinks([]),
      );
    }
    return () => {
      active = false;
    };
  }, [email, isOwner, reload]);

  const sorted = plans ? [...plans].sort((a, b) => Number(subscriptionState(b, now) === "active" || subscriptionState(b, now) === "ending") - Number(subscriptionState(a, now) === "active" || subscriptionState(a, now) === "ending")) : [];

  return (
    <Panel
      title={d.title}
      actions={
        <>
          <Link href={`/dashboard/subscription/credits/?email=${encodeURIComponent(email)}`} className={cn(buttonClasses({ variant: "ghost" }), "h-9 px-3")}>
            <Ticket className="size-4" aria-hidden />
            {content.credits.button}
          </Link>
          {isOwner ? (
            <Link href={`/dashboard/subscription/new/?email=${encodeURIComponent(email)}`} className={cn(buttonClasses({ variant: "ghost" }), "h-9 px-3")}>
              <Gift className="size-4" aria-hidden />
              {d.give}
            </Link>
          ) : null}
        </>
      }
    >
      {links.length > 0 ? (
        <div className="mb-4 space-y-3">
          {links.map((link) => (
            <CreditLinkCard key={link.id} link={link} onChanged={() => setReload((count) => count + 1)} />
          ))}
        </div>
      ) : null}
      {plans === null ? (
        <p className="text-sm text-muted">{p.loading}</p>
      ) : plans.length === 0 ? (
        links.length > 0 ? null : (
          <p className="text-sm text-muted">{d.none}</p>
        )
      ) : (
        <ul className="-my-1 divide-y divide-border">
          {sorted.map((plan) => {
            const { state, text } = stateOf(plan, now, p);
            return (
              <li key={plan.id}>
                <Link href={`/dashboard/subscription/?id=${plan.id}`} className="group flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  {plan.kind === "credits" ? <Ticket className="size-5 shrink-0 text-accent-ink" aria-hidden /> : <Crown className="size-5 shrink-0 text-accent-ink" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <PlanBadge name={plan.plan.name.en} credits={plan.kind === "credits"} faded={state === "ended" || state === "cancelled"} />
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
