"use client";

import { ChevronRight, Gift, TicketPercent } from "lucide-react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import { loadInsights } from "@/lib/dashboard/insights-data";
import { offerRows, offersTakeaway, renewalRate } from "@/lib/insights/offers";
import type { InsightsRange } from "@/lib/insights/periods";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../../DashboardShell";
import { dotted } from "../../parts";
import { Panel } from "../../ui/controls";
import { Card, count, Facts, How, TrendChip } from "../charts";
import type { Drill } from "../command/DrillPanel";
import { SegmentedBar, Shimmer, Takeaway } from "../kit/parts";
import { TabFailed, useTabData, type TabCache } from "../kit/useTabData";

/** Codes that worked green, didn't red: fixed series colours. */
const WORKED_SLOT = 3;
const FAILED_SLOT = 7;
/** Credits used violet, ended unused grey. */
const USED_SLOT = 0;

function Tile({ label, value, children, className }: { label: string; value: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-subtle/60 px-3 py-2.5", className)}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{value}</p>
      {children}
    </div>
  );
}

/**
 * Insights → Offers & plans. Offers: uses, new clients won, free requests
 * and (owners) the discount given and money brought in, each against the
 * period before; every offer with its bar, counts and cost per new client
 * (opening the offer); the takeaway; codes typed on the booking page. Plans:
 * running, ending in 30 days (opening those clients, with WhatsApp ready),
 * renewed, started, credits, payment links and plan checkouts. One call per
 * period (`insights_plans`), kept until ⟳. The team's own are left out, and
 * the team sees no money.
 */
export function OffersTab({
  range,
  cache,
  attempt,
  money,
  onDrill,
}: {
  range: InsightsRange;
  cache: TabCache;
  attempt: number;
  money: (paise: number) => string;
  onDrill: (drill: Drill) => void;
}) {
  const { content, isOwner } = useDashboard();
  const words = content.insights;
  const p = words.plans;
  const still = useReducedMotion();
  const { data, loading, failed, again } = useTabData(`plans|${range.from}|${range.to}`, () => loadInsights("plans", range), cache, attempt);

  if (!data) {
    if (failed) return <TabFailed full onRetry={again} />;
    return (
      <div role="status" aria-label={words.loading} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Shimmer className="h-[28rem]" />
        <Shimmer className="h-[28rem]" />
      </div>
    );
  }

  const { totals, plans } = data;
  const rows = offerRows(data.offers);
  const takeaway = offersTakeaway(data.offers, money);
  const renewed = renewalRate(plans.renewals);
  const ending = () => onDrill({ list: "clients", clients: { list: "ending" }, range: { from: range.from, to: range.to }, title: words.clients.list.titles.ending });
  const tiles = [
    { key: "uses", label: p.uses, now: totals.now.uses, before: totals.before.uses },
    { key: "newClients", label: p.newClients, now: totals.now.newClients, before: totals.before.newClients },
    ...(isOwner && totals.now.paise !== null
      ? [
          { key: "paise", label: p.money, now: totals.now.paise, before: totals.before.paise ?? 0, money: true },
          { key: "discount", label: p.discount, now: totals.now.discount ?? 0, before: totals.before.discount ?? 0, money: true, down: true },
        ]
      : [{ key: "free", label: p.free, now: totals.now.free, before: totals.before.free }]),
  ];

  return (
    <div className={cn("space-y-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
      {failed ? <TabFailed onRetry={again} /> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel title={p.title} text={p.text}>
          <div className="mt-2 space-y-5">
            <ul className="grid grid-cols-2 gap-2 xl:grid-cols-4">
              {tiles.map((tile) => (
                <li key={tile.key} className="rounded-2xl bg-subtle/60 px-3 py-2.5">
                  <p className="text-xs text-muted">{tile.label}</p>
                  <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-fg">{"money" in tile ? money(tile.now) : count(tile.now)}</p>
                  <TrendChip now={tile.now} before={tile.before} upIsGood={!("down" in tile)} money={"money" in tile ? money : undefined} />
                </li>
              ))}
            </ul>

            {rows.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">{p.noOffers}</p>
            ) : (
              <ul className="space-y-4">
                {rows.map((offer, at) => (
                  <li key={offer.id}>
                    <Link
                      href={`/dashboard/offer/?id=${offer.id}`}
                      className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-semibold text-fg group-hover:text-accent-ink">{offer.name}</span>
                          {offer.code ? <span className="shrink-0 rounded-md bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-muted">{offer.code}</span> : null}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-semibold tabular-nums text-fg">
                          {offer.paise !== null ? money(offer.paise) : offer.uses === 1 ? p.offerUse : fillTemplate(p.offerUses, { count: count(offer.uses) })}
                          <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                        </span>
                      </span>
                      <m.span
                        aria-hidden
                        className="mt-1.5 block h-2 origin-left rounded-full bg-chart-2"
                        style={{ width: `${Math.max(offer.share * 100, 2)}%` }}
                        initial={still ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.5, delay: at * 0.05, ease: [0.22, 1, 0.36, 1] }}
                      />
                      <span className="mt-1 block text-xs tabular-nums text-muted">
                        {dotted(
                          offer.paise !== null ? (offer.uses === 1 ? p.offerUse : fillTemplate(p.offerUses, { count: count(offer.uses) })) : null,
                          offer.newClients === 1 ? p.offerNewOne : fillTemplate(p.offerNew, { count: count(offer.newClients) }),
                          offer.free > 0 ? fillTemplate(p.offerFree, { count: count(offer.free) }) : null,
                          offer.discount !== null && offer.discount > 0 ? fillTemplate(p.offerOff, { amount: money(offer.discount) }) : null,
                          offer.costPerNew !== null ? fillTemplate(p.offerCost, { amount: money(offer.costPerNew) }) : null,
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <Takeaway text={takeaway ? fillTemplate(p.takeaway[takeaway.key as keyof typeof p.takeaway], takeaway.values) : null} />
            <How text={p.offersHow} />
          </div>
        </Panel>

        <div className="space-y-5">
          <Card title={p.codesTitle} how={p.codesHow}>
            {data.codes.tried === 0 ? (
              <p className="mt-1 text-sm text-muted">{p.codesNone}</p>
            ) : (
              <div className="mt-2 space-y-3">
                <p className="flex items-center gap-2 text-sm font-medium text-fg">
                  <TicketPercent className="size-4 text-accent-ink" aria-hidden />
                  {fillTemplate(p.codesTried, { count: count(data.codes.tried) })}
                </p>
                <SegmentedBar
                  label={p.codesTitle}
                  parts={[
                    { key: "worked", label: p.codesWorked, value: data.codes.worked, slot: WORKED_SLOT },
                    { key: "failed", label: p.codesFailed, value: data.codes.failed, slot: FAILED_SLOT },
                  ]}
                />
              </div>
            )}
          </Card>

          <Panel title={p.plansTitle} text={p.plansText}>
            <div className="mt-2 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Tile label={p.activePlans} value={count(plans.active.plans)} />
                <Tile label={p.activePacks} value={count(plans.active.packs)} />
                <button
                  type="button"
                  onClick={ending}
                  disabled={plans.endingSoon === 0}
                  className={cn(
                    "rounded-2xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    plans.endingSoon > 0 ? "border-accent/70 bg-subtle/60 hover:bg-subtle" : "border-transparent bg-subtle/60",
                  )}
                >
                  <span className="block text-xs text-muted">{p.ending}</span>
                  <span className="mt-0.5 block font-display text-xl font-semibold tabular-nums text-fg">{count(plans.endingSoon)}</span>
                  {plans.endingSoon > 0 ? (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-semibold text-accent-ink">
                      {p.endingAct}
                      <ChevronRight className="size-3.5" aria-hidden />
                    </span>
                  ) : null}
                </button>
                <Tile label={p.renewal} value={renewed === null ? "–" : fillTemplate(p.renewalValue, { percent: renewed })}>
                  {plans.renewals.ended > 0 ? (
                    <p className="text-[11px] tabular-nums text-muted">{fillTemplate(p.renewalText, { renewed: count(plans.renewals.renewed), ended: count(plans.renewals.ended) })}</p>
                  ) : null}
                </Tile>
              </div>
              {plans.paise !== null ? (
                <p className="flex items-center justify-between gap-3 rounded-2xl bg-accent/10 px-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2 text-fg">
                    <Gift className="size-4 text-accent-ink" aria-hidden />
                    {p.planMoney}
                  </span>
                  <span className="font-display text-lg font-semibold tabular-nums text-fg">{money(plans.paise)}</span>
                </p>
              ) : null}
              <How text={`${p.activeHow} ${p.endingHow} ${p.renewalHow}${plans.paise !== null ? ` ${p.planMoneyHow}` : ""}`} />
            </div>
          </Panel>
        </div>
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card title={p.startedTitle} how={p.startedHow}>
          <Facts
            items={[
              { key: "plans", label: p.startedPlans, value: count(plans.started.plans) },
              { key: "packs", label: p.startedPacks, value: count(plans.started.packs) },
              { key: "bought", label: p.bought, value: count(plans.started.bought) },
              { key: "free", label: p.complimentary, value: count(plans.started.free) },
            ]}
          />
        </Card>
        <Card title={p.creditsTitle} how={p.creditsHow}>
          <div className="space-y-3">
            <Facts items={[{ key: "given", label: p.given, value: count(plans.credits.given) }]} />
            {plans.credits.used + plans.credits.unused > 0 ? (
              <SegmentedBar
                label={p.creditsTitle}
                parts={[
                  { key: "used", label: p.used, value: plans.credits.used, slot: USED_SLOT },
                  { key: "unused", label: p.unused, value: plans.credits.unused, slot: null },
                ]}
              />
            ) : null}
          </div>
        </Card>
        <Card title={p.linksTitle} how={p.linksHow}>
          <Facts items={(Object.keys(p.links) as (keyof typeof p.links)[]).map((key) => ({ key, label: p.links[key], value: count(plans.links[key]) }))} />
        </Card>
        <Card title={p.checkoutsTitle} how={p.checkoutsHow}>
          <Facts
            items={[
              { key: "started", label: p.checkoutsStarted, value: count(plans.checkouts.started) },
              { key: "paid", label: p.checkoutsPaid, value: count(plans.checkouts.paid) },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
