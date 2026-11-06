"use client";

import { BadgePercent, ChevronRight, Plus, RotateCw, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { loadOffers, loadOfferUses, type OfferUse } from "@/lib/dashboard/offers-data";
import { fillTemplate, formatDayMonth, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientTag, Offer } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { Segmented } from "../ui/controls";
import { audienceText, discountText, offerState, scopeText, tabOf, untilText, type OfferState } from "./offer-words";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; offers: Offer[]; uses: Map<string, OfferUse>; tags: ClientTag[] };
type Labels = DashboardContent["offers"];
type Tab = keyof Labels["tabs"];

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
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("live");
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    Promise.all([loadOffers(), loadOfferUses(), loadClientTypes()]).then(
      ([offers, uses, types]) => active && setLoad({ status: "ready", offers, uses, tags: types.tags }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const rows =
    load.status === "ready"
      ? load.offers.map((offer) => {
          const use = load.uses.get(offer.id) ?? { uses: 0, discountPaise: 0, paidPaise: 0 };
          const state = offerState(offer, use.uses, now);
          return { offer, use, state, tab: tabOf(state) };
        })
      : [];
  const count = (which: Tab) => rows.filter((row) => row.tab === which).length;
  const shown = rows.filter((row) => row.tab === tab);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-fg">{o.title}</h1>
          <p className="mt-1 max-w-2xl text-muted">{o.text}</p>
        </div>
        <Link href="/dashboard/offer/?new=1" className={buttonClasses()}>
          <Plus className="size-4" aria-hidden />
          {o.new}
        </Link>
      </header>

      {load.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {o.loading}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : load.offers.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{o.empty}</p>
      ) : (
        <div className="space-y-4">
          <div className="max-w-full overflow-x-auto">
            <Segmented
              label={o.title}
              value={tab}
              onChange={setTab}
              options={(["live", "scheduled", "ended"] as const).map((value) => ({ value, label: `${o.tabs[value]} (${count(value)})` }))}
            />
          </div>
          {shown.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-muted">{o.empty}</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {shown.map(({ offer, use, state }) => (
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
                        {discountText(offer.discount, o)} · {scopeText(offer, serviceNames, o)} · {audienceText(offer, load.tags, o)}
                      </span>
                      <span className="mt-0.5 block text-xs tabular-nums text-muted">
                        {untilText(offer, o)} · {offer.maxUses !== null ? fillTemplate(o.usesOf, { count: use.uses, max: offer.maxUses }) : fillTemplate(o.uses, { count: use.uses })}
                        {use.uses > 0 ? ` · ${fillTemplate(o.gave, { off: formatPaise(use.discountPaise, "en"), paid: formatPaise(use.paidPaise, "en") })}` : ""}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
