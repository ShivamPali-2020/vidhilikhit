"use client";

import { ChevronRight, Loader2, Megaphone, Plus, RotateCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { useDebounced } from "@/hooks/use-debounced";
import { createCampaign, loadCampaigns, loadSubscribersPage, setSubscription } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Campaign, Subscriber } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { Panel, Switch } from "../ui/controls";
import { LoadMore } from "../ui/LoadMore";
import { useToast } from "../ui/Toaster";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; campaigns: Campaign[] };
type Labels = DashboardContent["campaigns"];

const STATUS_CLASS: Record<Campaign["status"], string> = {
  draft: "bg-subtle text-muted",
  scheduled: "bg-accent/15 text-accent-ink",
  sending: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  sent: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  cancelled: "bg-rose-600/10 text-rose-800 dark:text-rose-200",
};

/** A campaign's status as a small pill. */
export function CampaignStatus({ status, labels }: { status: Campaign["status"]; labels: Labels }) {
  return <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_CLASS[status])}>{labels.statuses[status]}</span>;
}

/** "Sent 2 Nov, 10:30" / "Goes …" / "Edited …". */
const whenLine = (campaign: Campaign, labels: Labels) =>
  campaign.status === "scheduled" && campaign.sendAt
    ? fillTemplate(labels.goesAt, { time: formatDateTime(campaign.sendAt, "en", IST) })
    : (campaign.status === "sent" || campaign.status === "cancelled" || campaign.status === "sending") && (campaign.finishedAt ?? campaign.startedAt)
      ? fillTemplate(labels.sentAt, { time: formatDateTime(campaign.finishedAt ?? campaign.startedAt ?? "", "en", IST) })
      : fillTemplate(labels.editedAt, { time: formatDateTime(campaign.updatedAt, "en", IST) });

/** The list as loaded for one search (`key`). */
type SubscriberList = { key: string; rows: Subscriber[]; total: number; yes: number; no: number };

/**
 * Everyone who said yes (or later no), each with a switch, most recent
 * change first: searched by the database and read 50 at a time.
 */
function Subscribers({ labels }: { labels: Labels }) {
  const { content } = useDashboard();
  const toast = useToast();
  const m = content.clients.marketing;
  const s = labels.subscribers;
  const [query, setQuery] = useState("");
  const [list, setList] = useState<SubscriberList | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const search = useDebounced(query.trim());

  useEffect(() => {
    let active = true;
    loadSubscribersPage({ query: search }).then(
      (page) => active && setList({ key: search, ...page }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [search]);

  const current = list?.key === search ? list : null;

  const more = async () => {
    if (!current) return;
    setLoadingMore(true);
    try {
      const page = await loadSubscribersPage({ query: search }, current.rows.length);
      setList((latest) => (latest?.key === search ? { ...latest, rows: [...latest.rows, ...page.rows] } : latest));
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  const toggle = async (row: Subscriber, on: boolean) => {
    setBusy(row.email);
    try {
      await setSubscription(row.email, on);
      const change = on ? 1 : -1;
      setList((latest) =>
        latest
          ? {
              ...latest,
              yes: latest.yes + change,
              no: latest.no - change,
              rows: latest.rows.map((item) => (item.email === row.email ? { ...item, subscribed: on, changedBy: "team", changedAt: new Date().toISOString() } : item)),
            }
          : latest,
      );
      toast({ text: fillTemplate(on ? m.savedOn : m.savedOff, { name: row.name || row.email }) });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  if (!list) return null;
  const everyone = list.yes + list.no;

  return (
    <Panel title={s.title} text={fillTemplate(s.count, { subscribed: list.yes.toLocaleString("en-IN"), unsubscribed: list.no.toLocaleString("en-IN") })}>
      {everyone === 0 ? (
        <p className="mt-3 text-sm text-muted">{s.empty}</p>
      ) : (
        <>
          <label className="relative mt-4 block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={s.search}
              aria-label={s.search}
              className="h-11 w-full rounded-full border border-border bg-bg pl-10 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          {current && current.rows.length === 0 ? <p className="mt-3 text-sm text-muted">{fillTemplate(s.noMatch, { query: search })}</p> : null}
          <ul className="mt-2 divide-y divide-border">
            {(current?.rows ?? []).map((row) => (
              <li key={row.email} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <Link href={`/dashboard/client/?email=${encodeURIComponent(row.email)}`} className="block truncate text-sm font-semibold text-fg hover:text-accent-ink">
                    {row.name || row.email}
                  </Link>
                  <span className="block truncate text-xs text-muted">
                    {row.name ? `${row.email} · ` : ""}
                    {s.how[row.changedBy]} · {formatDateTime(row.changedAt, "en", IST)}
                  </span>
                </span>
                <Switch checked={row.subscribed} disabled={busy === row.email} onChange={(on) => void toggle(row, on)} label={fillTemplate(m.switch, { name: row.name || row.email })} />
              </li>
            ))}
          </ul>
          {current ? <LoadMore shown={current.rows.length} total={current.total} more={current.rows.length < current.total} loading={loadingMore} onMore={() => void more()} /> : null}
        </>
      )}
    </Panel>
  );
}

/**
 * Campaigns (`/dashboard/campaigns/`, owners): every marketing email, newest
 * first, with its status and counts (each opens its editor), **New
 * campaign**, and the subscribers with a switch each.
 */
export function CampaignsPage() {
  const { content } = useDashboard();
  const c = content.campaigns;
  const router = useRouter();
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    loadCampaigns().then(
      (campaigns) => active && setLoad({ status: "ready", campaigns }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const create = async () => {
    setCreating(true);
    try {
      router.push(`/dashboard/campaign/?id=${await createCampaign({})}`);
    } catch {
      toast({ text: content.common.error, tone: "error" });
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-fg">{c.title}</h1>
          <p className="mt-1 max-w-2xl text-muted">{c.text}</p>
        </div>
        <Button onClick={create} disabled={creating}>
          {creating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
          {creating ? c.creating : c.new}
        </Button>
      </header>

      {load.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {c.loading}
        </p>
      ) : load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            {load.campaigns.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{c.empty}</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
                {load.campaigns.map((campaign) => (
                  <li key={campaign.id}>
                    <Link
                      href={`/dashboard/campaign/?id=${campaign.id}`}
                      className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-indigo text-brand-gold" aria-hidden>
                        <Megaphone className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className={cn("min-w-0 truncate font-semibold", campaign.subject.trim() ? "text-fg" : "italic text-muted")}>{campaign.subject.trim() || c.untitled}</span>
                          <CampaignStatus status={campaign.status} labels={c} />
                        </span>
                        <span className="block truncate text-sm text-muted">
                          {c.kinds[campaign.kind]} · {whenLine(campaign, c)}
                        </span>
                        {campaign.status === "sent" || campaign.status === "sending" || campaign.status === "cancelled" ? (
                          <span className="mt-1 block text-xs tabular-nums text-muted">
                            {c.stats.recipients} {campaign.recipients} · {c.stats.sent} {campaign.sent}
                            {campaign.failed > 0 ? ` · ${c.stats.failed} ${campaign.failed}` : ""}
                            {campaign.unsubscribed > 0 ? ` · ${c.stats.unsubscribed} ${campaign.unsubscribed}` : ""}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="px-1 text-xs text-muted">{c.limit}</p>
          </div>
          <Subscribers labels={c} />
        </div>
      )}
    </div>
  );
}
