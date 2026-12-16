"use client";

import Link from "next/link";
import { bucketsOf, type InsightsRange } from "@/lib/insights/periods";
import { fillSeries, percentOf, rankCounts } from "@/lib/insights/view";
import { fillTemplate } from "@/lib/format";
import type { ClientsInsights, CountMap, PlansInsights } from "@/types";
import { useDashboard } from "../DashboardShell";
import { BarList, Card, count, Facts, SeriesChart, Stat, StatGrid, type BarItem } from "./charts";

/**
 * Insights' Clients and Plans & offers tabs (docs/dashboard/SKILL.md →
 * Insights), each from one database call, unchanged until Step 3. Money is in
 * paise; the team's money numbers come back null and aren't shown.
 */

export type TabProps<T> = { data: T; range: InsightsRange; serviceNames: Record<string, string>; money: (paise: number) => string };

const useWords = () => useDashboard().content.insights;

/** A `{ key: count }` map as bars, named by `name`. */
const barsOf = (map: CountMap | null | undefined, name: (key: string) => string, limit = 8): BarItem[] =>
  rankCounts(map, limit).map((item) => ({ key: item.key, label: name(item.key), value: item.count }));

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>;
}

export function ClientsTab({ data, range, money }: TabProps<ClientsInsights>) {
  const w = useWords();
  const c = w.clients;
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={c.new} value={data.newNow} before={data.newBefore} how={c.newHow} />
        <Stat label={c.returning} value={data.returning} how={c.returningHow} />
        <Stat label={c.active} value={data.active} how={c.activeHow} />
        <Stat
          label={c.repeat}
          value={percentOf(data.repeatClients, data.everClients)}
          display={fillTemplate(c.repeatValue, { percent: percentOf(data.repeatClients, data.everClients) })}
          sub={fillTemplate(c.repeatText, { repeat: count(data.repeatClients), ever: count(data.everClients) })}
          how={c.repeatHow}
        />
        <Stat label={c.days} value={data.daysToReturn ?? 0} display={data.daysToReturn === null ? "–" : fillTemplate(c.daysValue, { days: data.daysToReturn })} how={c.daysHow} />
        <Stat label={c.signups} value={data.signups} how={c.signupsHow} />
        <Stat label={c.added} value={data.added} how={c.addedHow} />
        <Stat label={c.loyal} value={data.loyal} how={c.loyalHow} />
      </StatGrid>
      <Card title={c.seriesTitle} how={c.seriesHow}>
        <SeriesChart title={c.seriesTitle} labels={[c.seriesNew, c.seriesReturning]} rows={fillSeries(data.series, bucketsOf(range), ["new", "returning"])} unit={range.unit} />
      </Card>
      <Grid>
        <Card title={c.topTitle} how={c.topHow}>
          {data.top.length === 0 ? (
            <p className="text-sm text-muted">{w.nothing}</p>
          ) : (
            <ol className="divide-y divide-border/70">
              {data.top.map((client) => (
                <li key={client.email} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm">
                  <Link href={`/dashboard/client/?email=${encodeURIComponent(client.email)}`} className="min-w-0 truncate font-medium text-fg underline-offset-4 hover:text-accent-ink hover:underline">
                    {client.name || client.email}
                  </Link>
                  <span className="flex gap-3 tabular-nums text-muted">
                    <span>{fillTemplate(c.topBookings, { count: client.bookings })}</span>
                    <span>{fillTemplate(c.topSessions, { count: client.sessions })}</span>
                    {client.paise !== null ? <span className="font-semibold text-fg">{money(client.paise)}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title={c.langsTitle} how={c.langsHow}>
          <BarList items={barsOf(data.langs, (key) => w.langs[key as keyof typeof w.langs] ?? key)} />
        </Card>
      </Grid>
    </div>
  );
}

export function PlansTab({ data, money }: TabProps<PlansInsights>) {
  const w = useWords();
  const p = w.plans;
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={p.activePlans} value={data.active.plans} how={p.activeHow} />
        <Stat label={p.activePacks} value={data.active.packs} how={p.activeHow} />
        <Stat label={p.ending} value={data.endingSoon} how={p.endingHow} />
        {data.paise !== null ? <Stat label={p.money} value={data.paise} how={p.moneyHow} money={money} /> : null}
      </StatGrid>
      <Grid>
        <Card title={p.startedTitle} how={p.startedHow}>
          <Facts
            items={[
              { key: "plans", label: p.startedPlans, value: count(data.started.plans) },
              { key: "packs", label: p.startedPacks, value: count(data.started.packs) },
              { key: "bought", label: p.bought, value: count(data.started.bought) },
              { key: "paid", label: p.paid, value: count(data.started.paid) },
              { key: "free", label: p.free, value: count(data.started.free) },
            ]}
          />
        </Card>
        <Card title={p.creditsTitle} how={p.creditsHow}>
          <Facts
            items={[
              { key: "given", label: p.given, value: count(data.credits.given) },
              { key: "used", label: p.used, value: count(data.credits.used) },
              { key: "unused", label: p.unused, value: count(data.credits.unused) },
            ]}
          />
        </Card>
        <Card title={p.linksTitle} how={p.linksHow}>
          <Facts items={(Object.keys(p.links) as (keyof typeof p.links)[]).map((key) => ({ key, label: p.links[key], value: count(data.links[key] ?? 0) }))} />
        </Card>
        <Card title={p.checkoutsTitle} how={p.checkoutsHow}>
          <Facts
            items={[
              { key: "started", label: p.checkoutsStarted, value: count(data.checkouts.started) },
              { key: "paid", label: p.checkoutsPaid, value: count(data.checkouts.paid) },
            ]}
          />
        </Card>
        {data.offers ? (
          <Card title={p.offersTitle} how={p.offersHow}>
            {data.offers.length === 0 ? (
              <p className="text-sm text-muted">{p.noOffers}</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {data.offers.map((offer) => (
                  <li key={offer.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm">
                    <Link href={`/dashboard/offer/?id=${offer.id}`} className="min-w-0 truncate font-medium text-fg underline-offset-4 hover:text-accent-ink hover:underline">
                      {offer.name}
                    </Link>
                    <span className="flex flex-wrap gap-x-3 tabular-nums text-muted">
                      <span>{fillTemplate(p.offerUses, { count: offer.uses })}</span>
                      <span>{fillTemplate(p.offerDiscount, { amount: money(offer.discount) })}</span>
                      <span className="font-semibold text-fg">{fillTemplate(p.offerMoney, { amount: money(offer.paise) })}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}
        {data.marketing ? (
          <Card title={p.marketingTitle} how={p.marketingHow}>
            <Facts
              items={[
                { key: "subscribers", label: p.subscribers, value: count(data.marketing.subscribers) },
                { key: "joined", label: p.joined, value: count(data.marketing.joined) },
                { key: "left", label: p.left, value: count(data.marketing.left) },
                { key: "campaigns", label: p.campaigns, value: count(data.marketing.campaigns) },
                { key: "emails", label: p.emails, value: count(data.marketing.emails) },
              ]}
            />
          </Card>
        ) : null}
        <Card title={p.reviewsTitle} how={p.reviewsHow}>
          <Facts
            items={[
              { key: "received", label: p.reviewsReceived, value: count(data.reviews.received) },
              { key: "shown", label: p.reviewsShown, value: count(data.reviews.shown) },
              { key: "kundlis", label: p.kundlis, value: count(data.kundlis) },
            ]}
          />
        </Card>
      </Grid>
    </div>
  );
}
