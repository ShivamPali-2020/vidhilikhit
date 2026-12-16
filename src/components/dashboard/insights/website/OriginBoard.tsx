"use client";

import { ChevronRight, Globe } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { sourceName } from "@/lib/insights/client-visits";
import { percentOf } from "@/lib/insights/view";
import { bookingRate, channelSlot, levelOf, nodeTotals, ORIGIN_LEVELS, originNodes, tagName, websiteTakeaway, type OriginNode, type OriginPath } from "@/lib/insights/website";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { OriginLevel, SourcesInsights } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Panel } from "../../ui/controls";
import { count, How } from "../charts";
import { SegmentedBar, seriesBg, Takeaway } from "../kit/parts";

/** Rows shown before "Show all". */
const FIRST_ROWS = 8;

/** The name of a channel, source, campaign or content tag ('' is none: Direct, No campaign, No link tag). */
export function useOriginName() {
  const { content } = useDashboard();
  const w = content.insights;
  const channels = w.website.channels;
  return useMemo(
    () =>
      (level: OriginLevel, key: string): string => {
        if (level === "medium") return key === "" ? channels.direct : (channels[key as keyof typeof channels] ?? tagName(key));
        if (level === "source") return sourceName(key, { direct: w.direct, other: w.other, unknown: w.unknown });
        if (key === "") return level === "campaign" ? w.website.noCampaign : w.website.noContent;
        return tagName(key);
      },
    [channels, w],
  );
}

/** "12 visits" / "1 visit" (and chats, bookings). */
const counted = (value: number, many: string, one: string) => (value === 1 ? one : fillTemplate(many, { count: count(value) }));

/** A number that opens its list when it can. */
function Opens({ onOpen, label, children }: { onOpen: (() => void) | null; label: string; children: ReactNode }) {
  if (!onOpen) return <span className="tabular-nums text-fg">{children}</span>;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={label}
      className="rounded tabular-nums text-fg underline decoration-border decoration-dotted underline-offset-4 transition-colors hover:text-accent-ink hover:decoration-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {children}
    </button>
  );
}

type Props = {
  data: SourcesInsights;
  path: OriginPath;
  onPath: (path: OriginPath) => void;
  money: (paise: number) => string;
  /** Open the visits or the bookings under a path, named `what`. */
  onOpen: (list: "visits" | "bookings", path: OriginPath, what: string) => void;
};

/**
 * Website's drill-down: all channels → a channel's sources → a source's
 * campaigns → a campaign's links (content). At the top, two bars split the
 * visits and the bookings by channel, so a channel bringing more than its
 * share of bookings stands out. Each row has its share of the visits (light)
 * and of the bookings (dark) in its channel's colour, its chats and
 * bookings per 100 visits, and the money it brought in (owners); its name
 * opens the next level, its numbers open their lists.
 */
export function OriginBoard({ data, path, onPath, money, onOpen }: Props) {
  const { content } = useDashboard();
  const w = content.insights.website;
  const still = useReducedMotion();
  const name = useOriginName();
  const [all, setAll] = useState(false);
  const level = levelOf(path);
  const nodes = useMemo(() => originNodes(data, path), [data, path]);
  const totals = nodeTotals(nodes);
  const channelOf = (node: OriginNode) => channelSlot(level === "medium" ? node.key : (path.medium ?? ""));
  const shown = all ? nodes : nodes.slice(0, FIRST_ROWS);
  const chosen = ORIGIN_LEVELS.filter((at) => path[at] !== undefined);
  const trail = (upTo: number) => chosen.slice(0, upTo).map((at) => name(at, path[at]!));
  const takeaway = websiteTakeaway(nodes, (key) => name(level, key));

  const go = (next: OriginPath) => {
    setAll(false);
    onPath(next);
  };
  const pathTo = (upTo: number): OriginPath => Object.fromEntries(chosen.slice(0, upTo).map((at) => [at, path[at]]));
  const what = (node: OriginNode) => [...trail(chosen.length), name(level, node.key)].join(" › ");

  const t = data.totals;
  const totalsLine = [
    counted(t.visits, w.visits, w.visitsOne),
    t.chats === null ? null : counted(t.chats, w.chats, w.chatsOne),
    fillTemplate(w.totals, { bookings: counted(t.bookings, w.bookings, w.bookingsOne) }),
    t.paise !== null && t.paise > 0 ? fillTemplate(w.totalsMoney, { money: money(t.paise) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Panel title={w.boardTitle} text={w.boardText}>
      <div className="mt-1 space-y-4">
        <p className="text-sm text-muted">{totalsLine}</p>

        <nav aria-label={w.crumbs}>
          <ol className="flex flex-wrap items-center gap-1 text-sm">
            <li>
              <button
                type="button"
                onClick={() => go({})}
                aria-current={chosen.length === 0 ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  chosen.length === 0 ? "bg-primary text-on-primary" : "bg-subtle text-fg hover:bg-subtle/70",
                )}
              >
                <Globe className="size-3.5" aria-hidden />
                {w.all}
              </button>
            </li>
            {chosen.map((at, index) => {
              const last = index === chosen.length - 1;
              return (
                <li key={at} className="inline-flex items-center gap-1">
                  <ChevronRight className="size-3.5 text-muted" aria-hidden />
                  <button
                    type="button"
                    onClick={() => go(pathTo(index + 1))}
                    aria-current={last ? "page" : undefined}
                    className={cn(
                      "inline-flex h-8 max-w-[12rem] items-center gap-1.5 rounded-full px-3 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      last ? "bg-primary text-on-primary" : "bg-subtle text-fg hover:bg-subtle/70",
                    )}
                  >
                    {index === 0 ? <span aria-hidden className={cn("size-2 shrink-0 rounded-full", seriesBg(channelSlot(path.medium ?? "")))} /> : null}
                    <span className="truncate">{name(at, path[at]!)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {nodes.length === 0 ? (
          <p className="rounded-2xl bg-subtle/60 px-4 py-10 text-center text-sm text-muted">{w.empty}</p>
        ) : (
          <>
            {level === "medium" ? (
              <div className="grid gap-5 rounded-2xl bg-subtle/45 p-4 sm:grid-cols-2">
                {[
                  { key: "visits", title: w.shareVisits, value: (node: OriginNode) => node.visits ?? 0, total: totals.visits ?? 0 },
                  { key: "bookings", title: w.shareBookings, value: (node: OriginNode) => node.bookings, total: totals.bookings },
                ].map((bar) =>
                  bar.total > 0 ? (
                    <div key={bar.key}>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">{bar.title}</p>
                      <SegmentedBar
                        label={bar.title}
                        parts={[...nodes]
                          .sort((a, b) => (channelSlot(a.key) ?? 99) - (channelSlot(b.key) ?? 99) || a.key.localeCompare(b.key))
                          .map((node) => ({ key: node.key || "direct", label: name("medium", node.key), value: bar.value(node), slot: channelSlot(node.key) }))}
                      />
                    </div>
                  ) : null,
                )}
              </div>
            ) : null}

            <ul className="space-y-2.5">
              {shown.map((node, at) => {
                const label = name(level, node.key);
                const bg = seriesBg(channelOf(node));
                const visitShare = totals.visits && node.visits !== null ? percentOf(node.visits, totals.visits) : null;
                const bookingShare = totals.bookings > 0 ? percentOf(node.bookings, totals.bookings) : 0;
                const rate = bookingRate(node);
                const here = { ...path, [level]: node.key } as OriginPath;
                const grow = (delay: number) => ({
                  initial: still ? false : ({ scaleX: 0 } as const),
                  animate: { scaleX: 1 },
                  transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] as const },
                });
                return (
                  <li key={`${level}:${node.key}`} className="rounded-2xl border border-border/70 p-3 transition-colors hover:border-border sm:p-3.5">
                    <div className="flex items-center gap-2.5">
                      <span aria-hidden className={cn("size-3 shrink-0 rounded-full", bg)} />
                      {node.deeper ? (
                        <button
                          type="button"
                          onClick={() => go(here)}
                          aria-label={fillTemplate(w.open, { name: label })}
                          className="group flex min-w-0 flex-1 items-center gap-1 rounded text-left font-semibold text-fg transition-colors hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <span className="truncate">{label}</span>
                          <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                        </button>
                      ) : (
                        <span className="min-w-0 flex-1 truncate font-semibold text-fg">
                          {label}
                          {node.only ? <span className="ml-1.5 text-xs font-normal text-muted">{fillTemplate(w.via, { name: name(ORIGIN_LEVELS[ORIGIN_LEVELS.indexOf(level) + 1]!, node.only) })}</span> : null}
                        </span>
                      )}
                      {node.paise !== null && node.paise !== 0 ? <span className="shrink-0 font-display font-semibold tabular-nums text-fg">{money(node.paise)}</span> : null}
                    </div>

                    <div aria-hidden className="mt-2.5 space-y-1">
                      {visitShare !== null ? (
                        <div className="h-1.5 rounded-full bg-subtle">
                          <m.div className={cn("h-full origin-left rounded-full opacity-40", bg)} style={{ width: `${node.visits ? Math.max(visitShare, 1.5) : 0}%` }} {...grow(at * 0.04)} />
                        </div>
                      ) : null}
                      <div className="h-1.5 rounded-full bg-subtle">
                        <m.div className={cn("h-full origin-left rounded-full", bg)} style={{ width: `${node.bookings ? Math.max(bookingShare, 1.5) : 0}%` }} {...grow(at * 0.04 + 0.1)} />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                      {node.visits !== null ? (
                        <span>
                          <Opens onOpen={data.exact && node.visits > 0 ? () => onOpen("visits", here, what(node)) : null} label={fillTemplate(w.visitsTitle, { what: what(node) })}>
                            {counted(node.visits, w.visits, w.visitsOne)}
                          </Opens>
                          {visitShare !== null ? <span className="ml-1 text-xs tabular-nums text-muted">{fillTemplate(w.share, { percent: visitShare })}</span> : null}
                        </span>
                      ) : null}
                      {data.exact && node.chats > 0 ? <span className="tabular-nums text-fg">{counted(node.chats, w.chats, w.chatsOne)}</span> : null}
                      <span>
                        <Opens onOpen={node.bookings > 0 ? () => onOpen("bookings", here, what(node)) : null} label={fillTemplate(w.bookingsTitle, { what: what(node) })}>
                          {counted(node.bookings, w.bookings, w.bookingsOne)}
                        </Opens>
                        {totals.bookings > 0 ? <span className="ml-1 text-xs tabular-nums text-muted">{fillTemplate(w.share, { percent: bookingShare })}</span> : null}
                      </span>
                      {rate !== null && node.bookings > 0 ? <span className="text-xs tabular-nums text-muted">{fillTemplate(w.rate, { rate: rate.toLocaleString("en-IN") })}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            {nodes.length > FIRST_ROWS ? (
              <button
                type="button"
                onClick={() => setAll(!all)}
                className="rounded text-sm font-medium text-accent-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {all ? w.showLess : fillTemplate(w.showAll, { count: count(nodes.length) })}
              </button>
            ) : null}

            <p className="flex items-center gap-2 text-xs text-muted">
              <span aria-hidden className="inline-flex flex-col gap-0.5">
                <span className="h-1 w-5 rounded-full bg-muted/40" />
                <span className="h-1 w-5 rounded-full bg-muted" />
              </span>
              {w.barsKey}
            </p>
          </>
        )}

        {chosen.length === 0 && t.offSite > 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-2.5 text-xs leading-relaxed text-muted">
            {t.offSite === 1 ? w.offSiteOne : fillTemplate(w.offSite, { count: count(t.offSite) })}
          </p>
        ) : null}
        {!data.exact ? <p className="text-xs leading-relaxed text-muted">{w.older}</p> : null}

        <Takeaway text={takeaway ? fillTemplate(w.takeaway[takeaway.key as keyof typeof w.takeaway], takeaway.values) : null} />
        <How text={w.how} />
      </div>
    </Panel>
  );
}
