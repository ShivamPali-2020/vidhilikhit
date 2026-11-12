"use client";

import { BadgePercent, ChevronRight, Plus, RotateCw, Search, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { useDebounced } from "@/hooks/use-debounced";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { loadOffersPage, type DashboardOffer, type OfferCounts, type OfferTab } from "@/lib/dashboard/offers-data";
import { fillTemplate, formatDayMonth, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, Offer } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { PageHeader, Segmented } from "../ui/controls";
import { Pager, usePaging } from "../ui/Pager";
import { audienceText, discountText, offerState, scopeText, untilText, type OfferState } from "./offer-words";

type Load =
  | { key: string; status: "error" }
  | { key: string; status: "ready"; rows: DashboardOffer[]; total: number; counts: OfferCounts };
type Labels = DashboardContent["offers"];
type Tab = OfferTab;

const STATE_CLASS: Record<OfferState, string> = {
  live: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  paused: "bg-accent/15 text-accent-ink",
  scheduled: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  ended: "bg-subtle text-muted",
  usedUp: "bg-subtle text-muted",
  archived: "bg-subtle text-muted",
};

/** An offer's state as a small pill ("Starts 2 Nov" while it's coming up). */
export function OfferStatus({ offer, state, labels }: { offer: Offer; state: OfferState; labels: Labels }) {
  const text = state === "scheduled" ? fillTemplate(labels.statuses.scheduled, { date: formatDayMonth(offer.startsAt.slice(0, 10), "en") }) : labels.statuses[state];
  return <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", STATE_CLASS[state])}>{text}</span>;
}

/**
 * Offers (`/dashboard/offers/`, owners): running (paused ones too), coming
 * up and ended, each with what it takes off, on what, for whom, until when,
 * and how it did (bookings, discount given, paid). **New offer** opens the
 * editor.
 */
export function OffersPage({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const o = content.offers;
  const [load, setLoad] = useState<Load | null>(null);
  const [tags, setTags] = useState<ClientTag[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("live");
  const [query, setQuery] = useState("");
  const [now] = useState(() => Date.now());
  const search = useDebounced(query.trim());
  const paging = usePaging("offers");
  const key = [tab, search, paging.page, paging.size, attempt].join("|");

  useEffect(() => {
    let active = true;
    loadOffersPage(tab, search, paging.offset, paging.size).then(
      (page) => active && setLoad({ key, status: "ready", rows: page.rows, total: page.total, counts: page.counts }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, tab, search, paging.offset, paging.size]);

  useEffect(() => {
    let active = true;
    loadClientTypes().then(
      (types) => active && setTags(types.tags),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const current = load?.key === key ? load : null;
  const shown = load?.status === "ready" ? load : null;
  const anyOffer = shown ? shown.counts.live + shown.counts.scheduled + shown.counts.ended > 0 : false;

  const pickTab = (next: Tab) => {
    setTab(next);
    if (paging.page !== 1) paging.reset();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={o.title}
        text={o.text}
        actions={
          <Link href="/dashboard/offer/?new=1" className={buttonClasses()}>
            <Plus className="size-4" aria-hidden />
            {o.new}
          </Link>
        }
      />

      {!shown && current?.status !== "error" ? (
        <p role="status" className="py-16 text-center text-muted">
          {o.loading}
        </p>
      ) : current?.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : !anyOffer && !search ? (
        <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{o.empty}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-3xl border border-border/85 bg-surface p-3.5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] md:flex-row md:items-center md:justify-between md:p-4">
            <Segmented
              label={o.title}
              value={tab}
              onChange={pickTab}
              options={(["live", "scheduled", "ended"] as const).map((value) => ({
                value,
                label: shown ? `${o.tabs[value]} (${shown.counts[value]})` : o.tabs[value],
              }))}
            />
            <label className="relative block md:w-80">
              <span className="sr-only">{o.search}</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (paging.page !== 1) paging.reset();
                }}
                placeholder={o.search}
                className="h-11 w-full rounded-full border border-border bg-bg pl-10 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
              />
            </label>
          </div>
          {!shown || shown.rows.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-muted">
              {search ? fillTemplate(o.noMatch, { query: search }) : o.tabEmpty}
            </p>
          ) : (
            <div aria-busy={!current} className={cn("transition-opacity", !current && "opacity-60")}>
              <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border/85 bg-surface shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)]">
                {shown.rows.map(({ offer, use }) => {
                  const state = offerState(offer, use.uses, now);
                  return (
                    <li key={offer.id}>
                      <Link
                        href={`/dashboard/offer/?id=${offer.id}`}
                        className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                      >
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-indigo text-brand-gold" aria-hidden>
                          {offer.kind === "code" ? <Tag className="size-5" /> : <BadgePercent className="size-5" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="min-w-0 truncate font-semibold text-fg">{offer.name}</span>
                            <OfferStatus offer={offer} state={state} labels={o} />
                            {offer.code ? <span className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-xs font-semibold text-fg">{offer.code}</span> : null}
                          </span>
                          <span className="block text-sm text-muted">
                            {discountText(offer.discount, o)} · {scopeText(offer, serviceNames, o)} · {audienceText(offer, tags, o)}
                          </span>
                          <span className="mt-0.5 block text-xs tabular-nums text-muted">
                            {untilText(offer, o)} · {offer.maxUses !== null ? fillTemplate(o.usesOf, { count: use.uses, max: offer.maxUses }) : fillTemplate(o.uses, { count: use.uses })}
                            {use.uses > 0 ? ` · ${fillTemplate(o.gave, { off: formatPaise(use.discountPaise, "en"), paid: formatPaise(use.paidPaise, "en") })}` : ""}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Pager page={paging.page} size={paging.size} total={shown.total} onPage={paging.setPage} onSize={paging.setSize} className="mt-4" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
