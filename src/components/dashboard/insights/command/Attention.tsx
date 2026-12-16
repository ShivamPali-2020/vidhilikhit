"use client";

import { CheckCircle2, CreditCard, Eye, HandCoins, Inbox, RadioTower, TrendingDown, UserRoundSearch, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isSeen, markSeen, parseSeen, SEEN_KEY, type Seen } from "@/lib/insights/pulse";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AttentionItem, AttentionKey, InsightsTab, RowsList } from "@/types";
import { useDashboard } from "../../DashboardShell";
import { Shimmer } from "../kit/parts";

const ICONS: Record<AttentionKey, LucideIcon> = {
  requests: Inbox,
  refunds: HandCoins,
  interested: UserRoundSearch,
  failures: CreditCard,
  visitors: TrendingDown,
  source: RadioTower,
};

const readSeen = (): Seen => {
  try {
    return parseSeen(window.localStorage.getItem(SEEN_KEY));
  } catch {
    return {};
  }
};

const sourceName = (source: string) => source.charAt(0).toUpperCase() + source.slice(1);

export type AttentionAction = { kind: "list"; list: RowsList; days: number } | { kind: "tab"; tab: InsightsTab } | { kind: "link"; href: string };

/** What each card's button does: open its list (for the last `days`), another tab, or a page. */
const ACTIONS: Record<AttentionKey, AttentionAction> = {
  requests: { kind: "list", list: "requests", days: 30 },
  refunds: { kind: "link", href: "/dashboard/" },
  interested: { kind: "list", list: "interested", days: 7 },
  failures: { kind: "tab", tab: "payments" },
  visitors: { kind: "tab", tab: "website" },
  source: { kind: "tab", tab: "website" },
};

function AttentionCard({ item, onAct, onSeen }: { item: AttentionItem; onAct: (action: AttentionAction) => void; onSeen: (item: AttentionItem) => void }) {
  const { content } = useDashboard();
  const w = content.insights.command.attention;
  const words = w.items[item.key];
  const Icon = ICONS[item.key];
  const todo = item.kind === "todo";
  const values = { count: item.value, hours: item.hours ?? 0, usual: item.usual ?? 0, source: sourceName(item.source ?? "") };
  const title = "titleOne" in words && item.value === 1 ? words.titleOne : fillTemplate(words.title, values);
  const action = ACTIONS[item.key];
  const button = "inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  return (
    <article className="relative flex h-full flex-col gap-3 overflow-hidden rounded-3xl border border-border/85 bg-surface p-4 pl-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)]">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", todo ? "bg-rose-500" : "bg-amber-400")} />
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-2xl", todo ? "bg-rose-500/10 text-rose-700 dark:text-rose-300" : "bg-amber-400/15 text-amber-800 dark:text-amber-200")}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className={cn("text-[11px] font-semibold uppercase tracking-wide", todo ? "text-rose-700 dark:text-rose-300" : "text-amber-800 dark:text-amber-200")}>{todo ? w.todo : w.warning}</p>
          <h3 className="font-display text-base font-semibold leading-snug text-fg">{title}</h3>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted">{fillTemplate(words.text, values)}</p>
      <div className="mt-auto flex flex-wrap gap-2">
        {action.kind === "link" ? (
          <Link href={action.href} className={cn(button, "bg-primary text-on-primary hover:opacity-90")}>
            {words.action}
          </Link>
        ) : (
          <button type="button" onClick={() => onAct(action)} className={cn(button, "bg-primary text-on-primary hover:opacity-90")}>
            {words.action}
          </button>
        )}
        {todo ? null : (
          <button type="button" onClick={() => onSeen(item)} className={cn(button, "text-muted hover:bg-subtle hover:text-fg")}>
            {w.gotIt}
          </button>
        )}
      </div>
    </article>
  );
}

/**
 * Needs attention, under Pulse: to-dos (rose: requests waiting over a day,
 * refunds owed, interested people) stay until handled; warnings (amber:
 * payment failures, visitors, a quiet source) have Got it, which hides them
 * for 7 days in this browser unless they get worse. Swipes sideways on
 * phones; a grid on computers. "All clear" when there's nothing.
 */
export function Attention({ items, loading, failed, onAct }: { items: readonly AttentionItem[]; loading: boolean; failed: boolean; onAct: (action: AttentionAction) => void }) {
  const { content } = useDashboard();
  const w = content.insights.command.attention;
  const [seen, setSeen] = useState<Seen>(() => (typeof window === "undefined" ? {} : readSeen()));
  const [showAll, setShowAll] = useState(false);
  const [now] = useState(() => Date.now());

  const remember = (item: AttentionItem) => {
    const next = markSeen(seen, item, Date.now());
    setSeen(next);
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: it's hidden until the page is opened again.
    }
  };

  const hidden = items.filter((item) => isSeen(seen, item, now));
  const shown = showAll ? items : items.filter((item) => !isSeen(seen, item, now));

  return (
    <section aria-labelledby="attention-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="attention-title" className="font-display text-lg font-semibold text-fg">
          {w.title}
        </h2>
        {hidden.length > 0 && !showAll ? (
          <button type="button" onClick={() => setShowAll(true)} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Eye className="size-3.5" aria-hidden />
            {fillTemplate(w.hidden, { count: hidden.length })} · {w.showHidden}
          </button>
        ) : null}
      </div>
      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Shimmer className="h-36 rounded-3xl" />
          <Shimmer className="hidden h-36 rounded-3xl sm:block" />
        </div>
      ) : failed ? (
        <p className="rounded-3xl border border-border bg-surface px-4 py-3 text-sm text-muted">{w.error}</p>
      ) : shown.length === 0 ? (
        <div className="flex items-center gap-3 rounded-3xl border border-border/85 bg-surface px-4 py-3.5">
          <CheckCircle2 className="size-6 shrink-0 text-accent-ink" aria-hidden />
          <p className="text-sm">
            <span className="font-semibold text-fg">{w.allClear}</span> <span className="text-muted">{w.allClearText}</span>
          </p>
        </div>
      ) : (
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
          {shown.map((item) => (
            <li key={`${item.key}:${item.source ?? ""}`} className="w-[85%] max-w-sm shrink-0 snap-start sm:w-auto sm:max-w-none">
              <AttentionCard item={item} onAct={onAct} onSeen={remember} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
