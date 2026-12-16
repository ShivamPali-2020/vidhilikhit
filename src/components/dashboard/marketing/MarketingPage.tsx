"use client";

import { Archive, Plus, RotateCw, Sparkles } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { getPublicEnv } from "@/config/env";
import { DEFAULT_MARKETING_PERIOD, LINK_PLACES, MARKETING_PERIODS, STARTER_LINKS } from "@/config/marketing.config";
import { createLink, loadMarketingOverview, loadOfferCodes } from "@/lib/dashboard/marketing-links-data";
import { formatPaise } from "@/lib/format";
import { fieldsFor, groupByOccasion, occasionsOf, placeOf, platformOf, rankLinks, topLinkId, type totalsOf } from "@/lib/marketing/cards";
import { linkUrl } from "@/lib/marketing/links";
import { cn } from "@/lib/utils/cn";
import type { EmailLinkCard, LinkPlatform, MarketingLinkCard, MarketingOverview, MarketingPeriod } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { PageHeader, Segmented, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";
import { EmailCard, LinkCard } from "./LinkCard";
import { NewLinkSheet } from "./NewLinkSheet";
import { countWith } from "./parts";
import { PlatformMark } from "./platforms";

type Words = DashboardContent["marketing"];
type Load = { key: string; status: "error" } | { key: string; status: "ready"; data: MarketingOverview };
type Item = MarketingLinkCard | EmailLinkCard;
type Filter = "all" | LinkPlatform | "archived";
type PeriodKey = "d7" | "d30" | "d90" | "all";

const isEmail = (item: Item): item is EmailLinkCard => "sentAt" in item;
const keyOf = (item: Item): string => (isEmail(item) ? item.link : item.id);
const periodKey = (period: MarketingPeriod): PeriodKey => (period === null ? "all" : `d${period}`);

/** The platforms in the order New link shows them, then email. */
const PLATFORM_ORDER: readonly LinkPlatform[] = [...new Set<LinkPlatform>([...LINK_PLACES.map((place) => place.platform), "email"])];

/** One group's line: "12 visits · 3 chats · 1 booking · ₹1,100". */
function TotalsLine({ totals, words }: { totals: ReturnType<typeof totalsOf>; words: Words }) {
  const parts = [countWith(totals.visits, words.units.visits), countWith(totals.chats, words.units.chats), countWith(totals.bookings, words.units.bookings)];
  if (totals.paise !== null && totals.paise > 0) parts.push(formatPaise(totals.paise, "en"));
  return <p className="text-sm tabular-nums text-muted">{parts.join(" · ")}</p>;
}

/** No links yet: what the page is for, and the starter links a tap away. */
function EmptyState({ words, onMade }: { words: Words; onMade: () => void }) {
  const toast = useToast();
  const [making, setMaking] = useState<string | null>(null);
  const make = async (key: (typeof STARTER_LINKS)[number]) => {
    setMaking(key);
    try {
      await createLink(fieldsFor({ place: key, page: "/", lang: "en", name: words.places[key].name }));
      onMade();
    } catch {
      toast({ text: words.errors.generic, tone: "error" });
    } finally {
      setMaking(null);
    }
  };
  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/85 bg-surface p-6 text-center shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-10">
      <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-accent/15 blur-3xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 -left-12 size-56 rounded-full bg-primary/10 blur-3xl" />
      <Sparkles className="relative mx-auto size-8 text-accent-ink" aria-hidden />
      <h2 className="relative mt-3 font-display text-xl font-semibold text-fg sm:text-2xl">{words.empty.title}</h2>
      <p className="relative mt-2 text-muted">{words.empty.text}</p>
      <div className="relative mx-auto mt-6 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
        {STARTER_LINKS.map((key, index) => (
          <m.button
            key={key}
            type="button"
            disabled={making !== null}
            onClick={() => void make(key)}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.06 }}
            className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-bg p-4 text-sm font-semibold text-fg transition hover:-translate-y-1 hover:border-accent-ink/50 hover:shadow-md disabled:opacity-60"
          >
            <PlatformMark platform={placeOf(key).platform} size="lg" />
            {making === key ? words.empty.making : words.places[key].label}
          </m.button>
        ))}
      </div>
      <p className="relative mt-5 text-xs text-muted">{words.empty.note}</p>
    </div>
  );
}

/**
 * Marketing (`/dashboard/marketing/`, owners and the team): a card for each
 * saved link (and each sent email campaign, owners), best first, with what
 * it brought over the period; filter by platform, group by occasion, and
 * New link in three guided steps. The team sees everything but money.
 */
export function MarketingPage({ services }: { services: readonly { slug: string; name: string }[] }) {
  const { content, isOwner } = useDashboard();
  const words = content.marketing;
  const [period, setPeriod] = useState<MarketingPeriod>(DEFAULT_MARKETING_PERIOD);
  const [filter, setFilter] = useState<Filter>("all");
  const [grouped, setGrouped] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());
  const siteUrl = getPublicEnv().siteUrl;
  const key = `${period}|${attempt}`;

  useEffect(() => {
    let active = true;
    loadMarketingOverview(period).then(
      (data) => active && setLoad({ key, status: "ready", data }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, period]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    loadOfferCodes().then(
      (list) => active && setCodes(list),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [isOwner]);

  const current = load?.key === key ? load : null;
  // Keep the last numbers on screen while another period loads.
  const shown = load?.status === "ready" ? load.data : null;
  const links = shown?.links ?? [];
  const emails = shown?.emails ?? [];
  const live = links.filter((link) => link.archivedAt === null);
  const archived = links.filter((link) => link.archivedAt !== null);
  const present = new Set<LinkPlatform>(live.map((link) => platformOf(link.place)));
  if (emails.length > 0) present.add("email");
  const filters: Filter[] = ["all", ...PLATFORM_ORDER.filter((platform) => present.has(platform)), ...(archived.length > 0 ? (["archived"] as const) : [])];
  const activeFilter = filters.includes(filter) ? filter : "all";

  const items: Item[] =
    activeFilter === "archived"
      ? archived
      : activeFilter === "email"
        ? emails
        : activeFilter === "all"
          ? [...live, ...emails]
          : live.filter((link) => platformOf(link.place) === activeFilter);
  const topId = topLinkId([...live, ...emails.map((email) => ({ ...email, id: email.link }))]);
  const groups: { key: string; label: string | null; cards: Item[]; totals: ReturnType<typeof totalsOf> | null }[] = grouped
    ? groupByOccasion(items)
    : [{ key: "all", label: null, cards: rankLinks(items), totals: null }];
  const reload = () => setAttempt((value) => value + 1);

  const card = (item: Item, index: number) =>
    isEmail(item) ? (
      <EmailCard key={keyOf(item)} card={item} index={index} words={words} />
    ) : (
      <LinkCard key={keyOf(item)} card={item} url={linkUrl(item, siteUrl)} topId={topId} now={now} index={index} words={words} />
    );

  const filterLabel = (value: Filter) => (value === "all" ? words.all : value === "archived" ? words.archived : words.platforms[value]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={words.title}
        text={words.intro}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden />
            {words.newLink}
          </Button>
        }
      />

      {!shown && current?.status !== "error" ? (
        <p role="status" className="py-16 text-center text-muted">
          {words.loading}
        </p>
      ) : current?.status === "error" && !shown ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{words.error}</p>
          <Button variant="secondary" className="mt-4" onClick={reload}>
            <RotateCw className="size-4" aria-hidden />
            {words.retry}
          </Button>
        </div>
      ) : links.length === 0 && emails.length === 0 ? (
        <EmptyState words={words} onMade={reload} />
      ) : (
        <div className="space-y-5">
          <div className="space-y-3 rounded-3xl border border-border/85 bg-surface p-3.5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] md:p-4">
            <div role="radiogroup" aria-label={words.filterLabel} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {filters.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={activeFilter === value}
                  onClick={() => setFilter(value)}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    activeFilter === value ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                    value !== "all" && value !== "archived" && "pl-1.5",
                  )}
                >
                  {value === "archived" ? <Archive className="size-4" aria-hidden /> : value === "all" ? null : <PlatformMark platform={value} size="sm" className="size-7 rounded-full" />}
                  {filterLabel(value)}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Segmented
                label={words.periodLabel}
                value={periodKey(period)}
                onChange={(value) => setPeriod(MARKETING_PERIODS.find((item) => periodKey(item) === value) ?? DEFAULT_MARKETING_PERIOD)}
                options={MARKETING_PERIODS.map((item) => ({ value: periodKey(item), label: words.periods[periodKey(item)] }))}
              />
              <label className="inline-flex cursor-pointer items-center gap-3 self-end text-sm font-medium text-fg sm:self-auto">
                {words.byOccasion}
                <Switch checked={grouped} onChange={setGrouped} label={words.byOccasion} />
              </label>
            </div>
          </div>

          {items.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{words.nothing}</p>
          ) : (
            <div className={cn("space-y-8 transition-opacity", current ? "opacity-100" : "opacity-60")}>
              <AnimatePresence initial={false}>
                {groups.map((group) => (
                  <m.section key={group.key} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                    {grouped ? (
                      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border/70 pb-2">
                        <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-fg">
                          <Sparkles className="size-4 text-accent-ink" aria-hidden />
                          {group.label ?? words.noOccasion}
                        </h2>
                        {group.totals ? <TotalsLine totals={group.totals} words={words} /> : null}
                      </header>
                    ) : null}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{group.cards.map(card)}</div>
                  </m.section>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {creating ? (
        <NewLinkSheet words={words} services={services} occasions={occasionsOf(links)} codes={codes} onMade={reload} onClose={() => setCreating(false)} />
      ) : null}
    </div>
  );
}
