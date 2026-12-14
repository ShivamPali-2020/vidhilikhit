"use client";

import { ChevronRight, Crown, Gift, Plus, RotateCw, Search, Sparkles, Ticket } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { useDebounced } from "@/hooks/use-debounced";
import { loadPlans, loadSubscriptionsPage, type SubscriptionListRow } from "@/lib/dashboard/subscriptions-data";
import { totalCredits } from "@/lib/subscriptions/plans";
import { formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { SubscriptionPlan } from "@/types";
import { useDashboard } from "../DashboardShell";
import { PageHeader, Segmented } from "../ui/controls";
import { Pager, usePaging } from "../ui/Pager";
import { consultationsText, lineText, stateOf, STATE_CLASS, validityText } from "./plan-words";
import { PlanBadge } from "./PlanBadge";

type List = "active" | "ending" | "ended";
type Page = { status: "loading" } | { status: "error" } | { status: "ready"; rows: SubscriptionListRow[]; total: number; counts: Record<List, number> };

/**
 * Plans (`/dashboard/plans/`): **Clients with plans** (running, ending in 30
 * days, ended; searched and paged by the database), each opening that
 * client's plan; and for owners **Your plans**, each with its consultations,
 * length and price, to edit or give to a client. **New plan** and **Give a
 * plan** at the top (owners). Team members see the clients' plans only.
 */
export function PlansPage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content, isOwner } = useDashboard();
  const p = content.plans;
  const [view, setView] = useState<"clients" | "plans">("clients");
  const [list, setList] = useState<List>("active");
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim());
  const paging = usePaging("subscriptions");
  const [page, setPage] = useState<Page>({ status: "loading" });
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    loadSubscriptionsPage(list, search, paging.size, paging.offset).then(
      (result) => active && setPage({ status: "ready", ...result }),
      () => active && setPage({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [list, search, paging.size, paging.offset, attempt]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    loadPlans().then(
      (result) => active && setPlans(result),
      () => active && setPlans([]),
    );
    return () => {
      active = false;
    };
  }, [isOwner, attempt]);

  const retry = (
    <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
      <p className="text-fg">{content.gate.error}</p>
      <Button variant="secondary" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
        <RotateCw className="size-4" aria-hidden />
        {content.gate.retry}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Crown className="size-7 text-accent-ink" aria-hidden />
            {p.title}
          </span>
        }
        text={isOwner ? p.text : p.teamNote}
        actions={
          <>
            <Link href="/dashboard/subscription/credits/" className={buttonClasses({ variant: "secondary" })}>
              <Ticket className="size-4" aria-hidden />
              {content.credits.button}
            </Link>
            {isOwner ? (
              <>
                <Link href="/dashboard/subscription/new/" className={buttonClasses({ variant: "secondary" })}>
                  <Gift className="size-4" aria-hidden />
                  {p.assign}
                </Link>
                <Link href="/dashboard/plan/?new=1" className={buttonClasses()}>
                  <Plus className="size-4" aria-hidden />
                  {p.new}
                </Link>
              </>
            ) : null}
          </>
        }
      />

      {isOwner ? (
        <div>
          <Segmented
            label={p.title}
            value={view}
            onChange={setView}
            options={[
              { value: "clients", label: p.tabs.clients },
              { value: "plans", label: `${p.tabs.plans}${plans ? ` (${plans.filter((plan) => !plan.archivedAt).length})` : ""}` },
            ]}
          />
        </div>
      ) : null}

      {view === "plans" && isOwner ? (
        plans === null ? (
          <p role="status" className="py-16 text-center text-muted">
            {p.loading}
          </p>
        ) : plans.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-accent-ink/40 bg-accent/[0.05] px-5 py-12 text-center">
            <Sparkles className="mx-auto size-8 text-accent-ink" aria-hidden />
            <p className="mx-auto mt-3 max-w-md text-muted">{p.noPlans}</p>
            <Link href="/dashboard/plan/?new=1" className={cn(buttonClasses(), "mt-5")}>
              <Plus className="size-4" aria-hidden />
              {p.new}
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <li key={plan.id}>
                <Link
                  href={`/dashboard/plan/?id=${plan.id}`}
                  className={cn(
                    "group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-surface p-5 transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    plan.archivedAt || !plan.active ? "border-border opacity-70" : "border-accent-ink/40",
                  )}
                >
                  <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-[radial-gradient(circle,rgb(var(--c-accent)/0.25),transparent_70%)]" />
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <PlanBadge name={plan.name.en} faded={Boolean(plan.archivedAt) || !plan.active} />
                      {plan.ribbon ? <span className="mt-2 block text-xs font-semibold text-accent-ink">{plan.ribbon.en}</span> : null}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-2xl font-semibold tabular-nums text-fg">{formatPaise(plan.pricePaise, "en")}</span>
                      <span className="block text-xs text-muted">{validityText(plan.validity, p)}</span>
                    </span>
                  </span>
                  <span className="mt-4 block text-sm font-semibold text-fg">{consultationsText(totalCredits(plan.lines), p)}</span>
                  <span className="mt-1 block space-y-0.5 text-sm text-muted">
                    {plan.lines.map((line) => (
                      <span key={line.id} className="block truncate">
                        {lineText(line, serviceNames, p)}
                      </span>
                    ))}
                  </span>
                  <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 text-[11px] font-semibold">
                    {plan.archivedAt ? <span className="rounded-full bg-subtle px-2 py-0.5 text-muted">{p.flags.archived}</span> : null}
                    {!plan.active && !plan.archivedAt ? <span className="rounded-full bg-subtle px-2 py-0.5 text-muted">{p.flags.off}</span> : null}
                    <span className="rounded-full bg-subtle px-2 py-0.5 text-muted">{plan.shown ? p.flags.site : p.flags.link}</span>
                    <span className="ml-auto inline-flex items-center gap-0.5 text-accent-ink">
                      {p.open}
                      <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-3xl border border-border/85 bg-surface p-3.5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] md:flex-row md:items-center md:justify-between md:p-4">
            <Segmented
              label={p.tabs.clients}
              value={list}
              onChange={(value) => {
                setList(value);
                paging.reset();
              }}
              options={(["active", "ending", "ended"] as const).map((value) => ({
                value,
                label: page.status === "ready" ? `${p.lists[value]} (${page.counts[value]})` : p.lists[value],
              }))}
            />
            <label className="relative block md:w-80">
              <span className="sr-only">{p.search}</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  paging.reset();
                }}
                placeholder={p.search}
                className="h-11 w-full rounded-full border border-border bg-bg pl-10 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
              />
            </label>
          </div>
          {page.status === "loading" ? (
            <p role="status" className="py-16 text-center text-muted">
              {p.loading}
            </p>
          ) : page.status === "error" ? (
            retry
          ) : page.rows.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{p.noClients}</p>
          ) : (
            <>
              <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
                {page.rows.map((row) => {
                  const { state, text } = stateOf(row, now, p);
                  return (
                    <li key={row.id}>
                      <Link
                        href={`/dashboard/subscription/?id=${row.id}`}
                        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                      >
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-indigo font-display text-lg font-semibold text-brand-gold" aria-hidden>
                          {(row.contactName || row.email).slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="min-w-0 truncate font-semibold text-fg">{row.contactName || row.email}</span>
                            <PlanBadge name={row.planName} credits={row.kind === "credits"} faded={state === "ended" || state === "cancelled"} />
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                            <span className="truncate [overflow-wrap:anywhere]">{row.email}</span>
                            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATE_CLASS[state])}>{text}</span>
                            <span className="text-xs">{p.paidBy[row.paidBy]}</span>
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Pager page={paging.page} size={paging.size} total={page.total} onPage={paging.setPage} onSize={paging.setSize} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
