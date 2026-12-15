"use client";

import Link from "next/link";
import { bucketsOf, type InsightsRange } from "@/lib/insights/periods";
import { fillSeries, percentOf, rankCounts } from "@/lib/insights/view";
import { fillTemplate, formatLongDate } from "@/lib/format";
import type { BookingsInsights, ClientsInsights, CountMap, MoneyInsights, OverviewInsights, PlansInsights, WebsiteInsights } from "@/types";
import { useDashboard } from "../DashboardShell";
import { ComboMark } from "../parts";
import { BarList, Card, count, Facts, Funnel, Heatmap, SeriesChart, Stat, StatGrid, type BarItem } from "./charts";

/**
 * Insights' tabs (docs/dashboard/SKILL.md → Insights), each from one database
 * call. Money is in paise; the team's money numbers come back null and aren't
 * shown.
 */

export type TabProps<T> = { data: T; range: InsightsRange; serviceNames: Record<string, string>; money: (paise: number) => string };

const useWords = () => useDashboard().content.insights;

/** A traffic source's name: Direct, Other, Not known, or the site ("google" → "Google", "x" → "X"). */
const useSourceLabel = () => {
  const w = useWords();
  return (key: string): string => {
    if (key === "direct") return w.direct;
    if (key === "other") return w.other;
    if (key === "unknown" || key === "") return w.unknown;
    return key.length <= 2 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
  };
};

/** A `{ key: count }` map as bars, named by `name`. */
const barsOf = (map: CountMap | null | undefined, name: (key: string) => string, limit = 8): BarItem[] =>
  rankCounts(map, limit).map((item) => ({ key: item.key, label: name(item.key), value: item.count }));

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>;
}

export function OverviewTab({ data, range, money }: TabProps<OverviewInsights>) {
  const w = useWords();
  const o = w.overview;
  const f = data.funnel;
  const steps = (["visitors", "consult", "form", "started", "sent", "confirmed", "held"] as const)
    // Before the visitor counter went live there are only the booking steps.
    .filter((key) => f.visitors > 0 || !["visitors", "consult", "form"].includes(key))
    .map((key) => ({ key, label: o.steps[key], value: f[key] }));
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={o.tiles.bookings} value={data.now.bookings} before={data.before.bookings} how={o.how.bookings} />
        <Stat label={o.tiles.sessions} value={data.now.sessions} before={data.before.sessions} how={o.how.sessions} />
        <Stat label={o.tiles.newClients} value={data.now.newClients} before={data.before.newClients} how={o.how.newClients} />
        {data.now.money !== null && data.before.money !== null ? (
          <Stat label={o.tiles.money} value={data.now.money} before={data.before.money} how={o.how.money} money={money} />
        ) : null}
        <Stat label={o.tiles.visitors} value={data.now.visitors} before={data.before.visitors} how={o.how.visitors} />
        <Stat label={o.tiles.paymentProblems} value={data.now.paymentProblems} before={data.before.paymentProblems} how={o.how.paymentProblems} upIsGood={false} />
      </StatGrid>
      <Grid>
        <Card title={o.funnelTitle} text={o.funnelText} how={o.funnelHow}>
          <Funnel steps={steps} />
          {f.again > 0 ? <p className="mt-3 text-xs text-muted">{fillTemplate(o.again, { count: f.again })}</p> : null}
        </Card>
        <Card title={o.seriesTitle} how={o.seriesHow}>
          <SeriesChart title={o.seriesTitle} labels={[o.seriesBookings, o.seriesSessions]} rows={fillSeries(data.series, bucketsOf(range), ["bookings", "sessions"])} unit={range.unit} />
        </Card>
      </Grid>
    </div>
  );
}

export function BookingsTab({ data, range, serviceNames }: TabProps<BookingsInsights>) {
  const w = useWords();
  const b = w.bookings;
  const sourceLabel = useSourceLabel();
  const statuses = (Object.keys(b.statuses) as (keyof typeof b.statuses)[]).map((key) => ({ key, label: b.statuses[key], value: data.statuses[key] ?? 0 })).filter((item) => item.value > 0);
  const ways = (Object.keys(b.ways) as (keyof typeof b.ways)[]).map((key) => ({ key, label: b.ways[key], value: data.ways[key] ?? 0 }));
  const services = [...data.services]
    .sort((x, y) => y.count - x.count)
    .map((service) => ({
      key: service.slug,
      label: (
        <span className="inline-flex items-center gap-2">
          {serviceNames[service.slug] ?? service.slug}
          {service.combo ? <ComboMark label={b.combo} compact /> : null}
        </span>
      ),
      value: service.count,
      note: fillTemplate(b.held, { count: service.held }),
    }));
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={b.total} value={data.total} before={data.before} how={w.overview.how.bookings} />
        <Stat label={b.lead} value={data.leadDays ?? 0} display={data.leadDays === null ? "–" : fillTemplate(b.leadValue, { days: data.leadDays })} how={b.leadHow} />
        <Stat label={b.wait} value={data.waitHours ?? 0} display={data.waitHours === null ? "–" : fillTemplate(b.waitValue, { hours: data.waitHours })} how={b.waitHow} />
        <Stat label={b.rescheduled} value={data.rescheduled} how={b.rescheduledHow} />
      </StatGrid>
      <Card title={b.seriesTitle} how={b.seriesHow}>
        <SeriesChart
          title={b.seriesTitle}
          labels={[b.made, b.confirmed, b.declined, b.cancelled]}
          rows={fillSeries(data.series, bucketsOf(range), ["made", "confirmed", "declined", "cancelled"])}
          unit={range.unit}
        />
      </Card>
      <Grid>
        <Card title={b.statusTitle} how={b.statusHow}>
          <BarList items={statuses} />
        </Card>
        <Card title={b.servicesTitle} how={b.servicesHow}>
          <BarList items={services} />
        </Card>
        <Card title={b.waysTitle} how={b.waysHow}>
          <BarList items={ways} />
        </Card>
        <Card title={b.sourcesTitle} how={b.sourcesHow}>
          <BarList items={data.sources.map((item) => ({ key: item.key, label: sourceLabel(item.key), value: item.count }))} />
        </Card>
        <Card title={b.langsTitle} how={b.langsHow}>
          <BarList items={barsOf(data.langs, (key) => w.langs[key as keyof typeof w.langs] ?? key)} />
        </Card>
        <Card title={b.heatTitle} how={b.heatHow}>
          <Heatmap cells={data.heat} />
        </Card>
      </Grid>
    </div>
  );
}

export function MoneyTab({ data, range, serviceNames, money }: TabProps<MoneyInsights>) {
  const w = useWords();
  const m = w.money;
  const net = (parts: MoneyInsights["now"]) => parts.online + parts.direct + parts.plans - parts.refunds;
  const average = (parts: MoneyInsights["now"]) => (parts.paidSessions > 0 ? Math.round((parts.online + parts.direct) / parts.paidSessions) : 0);
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={m.net} value={net(data.now)} before={net(data.before)} how={m.netHow} money={money} />
        <Stat label={m.online} value={data.now.online} before={data.before.online} how={m.onlineHow} money={money} />
        <Stat label={m.direct} value={data.now.direct} before={data.before.direct} how={m.directHow} money={money} />
        <Stat label={m.plans} value={data.now.plans} before={data.before.plans} how={m.plansHow} money={money} />
        <Stat label={m.refunds} value={data.now.refunds} before={data.before.refunds} how={m.refundsHow} money={money} upIsGood={false} />
        <Stat label={m.average} value={average(data.now)} before={average(data.before)} how={m.averageHow} money={money} />
        <Stat label={m.discounts} value={data.now.discounts} before={data.before.discounts} how={m.discountsHow} money={money} upIsGood={false} />
        <Stat label={m.gatewayDiscounts} value={data.now.gatewayDiscounts} before={data.before.gatewayDiscounts} how={m.gatewayDiscountsHow} money={money} upIsGood={false} />
      </StatGrid>
      <Card title={m.seriesTitle} how={m.seriesHow}>
        <SeriesChart
          title={m.seriesTitle}
          labels={[m.online, m.direct, m.plans, m.refunds]}
          rows={fillSeries(data.series, bucketsOf(range), ["online", "direct", "plans", "refunds"])}
          unit={range.unit}
          below={[3]}
          format={money}
        />
      </Card>
      <Grid>
        <Card title={m.servicesTitle} how={m.servicesHow}>
          <BarList
            items={[...data.services].sort((x, y) => y.paise - x.paise).map((service) => ({ key: service.slug, label: serviceNames[service.slug] ?? service.slug, value: service.paise, note: count(service.count) }))}
            format={money}
          />
        </Card>
        <Card title={m.refundsTitle} how={m.refundsHow}>
          <BarList
            items={data.refundReasons.map((reason) => ({ key: reason.key, label: m.reasons[reason.key as keyof typeof m.reasons] ?? reason.key, value: reason.paise, note: count(reason.count) }))}
            format={money}
          />
        </Card>
      </Grid>
    </div>
  );
}

export function ClientsTab({ data, range, money }: TabProps<ClientsInsights>) {
  const w = useWords();
  const c = w.clients;
  return (
    <div className="space-y-4">
      <StatGrid>
        <Stat label={c.new} value={data.newNow} before={data.newBefore} how={w.overview.how.newClients} />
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
        <Card title={c.langsTitle} how={w.bookings.langsHow}>
          <BarList items={barsOf(data.langs, (key) => w.langs[key as keyof typeof w.langs] ?? key)} />
        </Card>
      </Grid>
    </div>
  );
}

export function WebsiteTab({ data, range }: TabProps<WebsiteInsights>) {
  const w = useWords();
  const s = w.website;
  const sourceLabel = useSourceLabel();
  return (
    <div className="space-y-4">
      {data.since === null ? <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm text-fg">{s.notYet}</p> : null}
      <StatGrid>
        <Stat label={s.visitors} value={data.now.visitors} before={data.before.visitors} how={s.visitorsHow} />
        <Stat label={s.views} value={data.now.views} before={data.before.views} how={s.viewsHow} />
        <Stat label={s.consult} value={data.now.consult} before={data.before.consult} how={s.consultHow} />
        <Stat label={s.form} value={data.now.form} before={data.before.form} how={s.formHow} />
        <Stat label={s.tool} value={data.now.tool} before={data.before.tool} how={s.toolHow} />
      </StatGrid>
      <Card title={s.seriesTitle} how={s.seriesHow}>
        <SeriesChart title={s.seriesTitle} labels={[s.visitors, s.views]} rows={fillSeries(data.series, bucketsOf(range), ["visitors", "views"])} unit={range.unit} />
      </Card>
      <Grid>
        <Card title={s.pagesTitle} how={s.pagesHow}>
          <BarList items={barsOf(data.pages, (key) => (key === "other" ? w.other : key), 10)} />
        </Card>
        <Card title={s.sourcesTitle} how={s.sourcesHow}>
          <BarList items={barsOf(data.sources, sourceLabel)} />
        </Card>
        <Card title={s.devicesTitle}>
          <BarList items={barsOf(data.devices, (key) => w.devices[key as keyof typeof w.devices] ?? (key === "other" ? w.other : key))} />
        </Card>
        <Card title={s.langsTitle}>
          <BarList items={barsOf(data.langs, (key) => w.langs[key as keyof typeof w.langs] ?? (key === "other" ? w.other : key))} />
        </Card>
      </Grid>
      <div className="space-y-1 rounded-3xl border border-dashed border-border px-5 py-4 text-xs leading-relaxed text-muted">
        {data.since ? <p className="font-medium text-fg">{fillTemplate(s.since, { date: formatLongDate(data.since, "en") })}</p> : null}
        <p>{s.privacy}</p>
      </div>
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
