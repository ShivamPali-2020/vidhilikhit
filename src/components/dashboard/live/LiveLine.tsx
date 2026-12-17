"use client";

import { Monitor, Smartphone, Tablet } from "lucide-react";
import { sourceName } from "@/lib/insights/client-visits";
import { closeness, type Closeness } from "@/lib/insights/live";
import { durationText, visitorName } from "@/lib/insights/person";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { LiveRowItem } from "@/types";
import { useDashboard } from "../DashboardShell";
import { dotted } from "../parts";
import { useOpenJourney, usePageName } from "../insights/person/PersonJourney";

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const;
const CLOSE_PILL: Record<Exclude<Closeness, null>, string> = {
  booked: "bg-accent text-on-accent",
  booking: "bg-accent/20 text-accent-ink",
  chat: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
};

/** The green pulse beside someone on the website now. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("relative flex size-3", className)}>
      <span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex size-3 rounded-full border-2 border-surface bg-emerald-500" />
    </span>
  );
}

/**
 * One person on the website now: who (the client, else "A visitor from
 * Pune"), the page they're on and for how long, how close they are to
 * booking, and (unless `compact`) where they came from, device, time on the
 * site and pages. The whole row opens their journey. `now`: when the list
 * was read, so times match it.
 */
export function LiveLine({ row, now, serviceNames, compact = false }: { row: LiveRowItem; now: number; serviceNames: Record<string, string>; compact?: boolean }) {
  const { content } = useDashboard();
  const w = content.live;
  const words = content.insights;
  const open = useOpenJourney();
  const pageName = usePageName(serviceNames);
  const Icon = DEVICE_ICON[row.device] ?? Monitor;
  const name = visitorName(row.person, row.city, words.person);
  const close = closeness(row.steps);
  const time = (from: string) => {
    const seconds = Math.max(0, (now - Date.parse(from)) / 1000);
    return seconds < 30 ? w.justArrived : durationText(seconds, words.person.duration);
  };
  const origin = row.linkName ?? (row.source === "direct" ? null : sourceName(row.source, { direct: words.direct, other: words.other, unknown: words.unknown }));
  const pageFor = Math.max(0, (now - Date.parse(row.pageAt)) / 1000);
  const body = (
    <>
      <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-full", row.person ? "bg-primary font-display text-base font-semibold text-on-primary" : "bg-subtle text-muted")}>
        {row.person ? name.trim().charAt(0).toUpperCase() || "?" : <Icon className="size-[18px]" aria-hidden />}
        <LiveDot className="absolute -right-0.5 -top-0.5" />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate font-semibold text-fg">{name}</span>
          {close ? <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", CLOSE_PILL[close])}>{w.close[close]}</span> : null}
        </span>
        <span className="block truncate text-sm text-fg">
          {fillTemplate(w.onPage, { page: pageName(row.page) })}
          {pageFor >= 30 ? <span className="text-muted"> · {fillTemplate(w.pageFor, { time: durationText(pageFor, words.person.duration) })}</span> : null}
        </span>
        {compact ? null : (
          <span className="block truncate text-xs text-muted">
            {dotted(
              origin ? fillTemplate(w.from, { source: origin }) : w.direct,
              content.clients.detail.visits.devices[row.device],
              row.city,
              fillTemplate(w.onSite, { time: time(row.startedAt) }),
              row.views === 1 ? words.command.lists.pagesOne : fillTemplate(words.command.lists.pages, { count: row.views }),
              row.newVisitor ? words.command.lists.newVisitor : w.returning,
            )}
          </span>
        )}
      </span>
    </>
  );
  return open ? (
    <button
      type="button"
      onClick={() => open({ visit: row.visit })}
      aria-label={fillTemplate(words.person.openLabel, { name })}
      className="flex w-full items-start gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {body}
    </button>
  ) : (
    <div className="flex items-start gap-3 px-2 py-2.5">{body}</div>
  );
}
