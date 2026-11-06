"use client";

import { Eye, Mail, RotateCw, Search } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { loadCampaignSendCounts, loadCampaignSendsPage } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Campaign, CampaignSend, SendCounts } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips, Panel } from "../ui/controls";
import { LoadMore } from "../ui/LoadMore";

type Labels = DashboardContent["campaigns"]["editor"]["recipients"];
type Filter = "all" | "sent" | "failed" | "skipped" | "waiting";
/** The list as loaded for one filter and search (`key`). */
type Load = { key: string; sends: CampaignSend[]; total: number };

/** Where one recipient stands, as the list's filters group them. */
const groupOf = (send: CampaignSend): Exclude<Filter, "all"> => (send.status === "queued" || send.status === "sending" ? "waiting" : send.status);

const STATUS_CLASS: Record<Exclude<Filter, "all">, string> = {
  sent: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  failed: "bg-rose-600/15 text-rose-800 dark:text-rose-200",
  skipped: "bg-subtle text-muted",
  waiting: "bg-sky-600/15 text-sky-800 dark:text-sky-200",
};

/** More than this many and the list gets a search. */
const SEARCH_FROM = 8;

type CampaignRecipientsProps = {
  campaign: Campaign;
  /** A recipient's name: as their email greeted them, else as they booked or subscribed. */
  nameOf: (send: CampaignSend) => string;
  /** The recipient whose own email the preview shows, or null for the email everyone got. */
  selected: string | null;
  onSelect: (send: CampaignSend | null) => void;
  /** Open with this client's email shown (a client's page links here with `?to=`). */
  initial: string | null;
  labels: Labels;
};

/**
 * Who a scheduled, sending or sent campaign went to: each client with where
 * their email stands (sent and when, failed with the email service's reason,
 * skipped because they unsubscribed first, or still waiting), filtered and
 * searchable. **See their email** shows exactly what that client got: their
 * name, their language. Campaigns sent before November 2026 kept their counts
 * only.
 */
export function CampaignRecipients({ campaign, nameOf, selected, onSelect, initial, labels }: CampaignRecipientsProps) {
  const { content } = useDashboard();
  const [counts, setCounts] = useState<SendCounts | null>(null);
  const [load, setLoad] = useState<Load | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const search = useDebounced(query.trim());
  // Read again as the counts move while it goes out.
  const progress = campaign.sent + campaign.failed;
  const key = [campaign.id, filter, search, progress, attempt].join("|");

  // `?to=`: that client's own email in the preview, found by the database.
  const opened = useEffectEvent(() => {
    if (!initial || selected) return;
    loadCampaignSendsPage(campaign.id, { query: initial }, 0, 5).then(
      ({ rows }) => {
        const wanted = rows.find((send) => send.email === initial.toLowerCase());
        if (wanted) onSelect(wanted);
      },
      () => undefined,
    );
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => opened());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let active = true;
    loadCampaignSendCounts(campaign.id).then(
      (next) => {
        if (!active) return;
        setCounts(next);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [campaign.id, progress, attempt]);

  useEffect(() => {
    let active = true;
    loadCampaignSendsPage(campaign.id, { status: filter, query: search }).then(
      ({ rows, total }) => active && setLoad({ key, sends: rows, total }),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [key, campaign.id, filter, search]);

  if (failed) {
    return (
      <Panel title={labels.title}>
        <p className="mt-2 text-sm text-fg">{content.gate.error}</p>
        <Button variant="secondary" className="mt-3" onClick={() => setAttempt((value) => value + 1)}>
          <RotateCw className="size-4" aria-hidden />
          {content.gate.retry}
        </Button>
      </Panel>
    );
  }
  if (!counts) return null;

  if (counts.total === 0) {
    // Scheduled (nobody listed yet), or sent before recipients were kept.
    if (campaign.status === "scheduled") return null;
    return (
      <Panel title={labels.title}>
        <p className="mt-2 text-sm text-muted">{campaign.recipients > 0 ? labels.notKept : labels.none}</p>
      </Panel>
    );
  }

  const count = (which: Filter) =>
    which === "all" ? counts.total : which === "waiting" ? counts.queued + counts.sending : counts[which];
  const filters = (["all", "sent", "failed", "skipped", "waiting"] as const).filter((which) => which === "all" || count(which) > 0);
  const listed = load?.key === key ? load : null;
  const shown = listed?.sends ?? [];

  const more = async () => {
    if (!listed) return;
    setLoadingMore(true);
    try {
      const page = await loadCampaignSendsPage(campaign.id, { status: filter, query: search }, listed.sends.length);
      setLoad((latest) => (latest?.key === key ? { ...latest, sends: [...latest.sends, ...page.rows] } : latest));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <Panel title={labels.title} text={fillTemplate(labels.text, { count: counts.total.toLocaleString("en-IN") })}>
      {filters.length > 2 ? (
        <ChoiceChips
          label={labels.title}
          value={filter}
          onChange={setFilter}
          choices={filters.map((which) => ({ value: which, label: `${labels.filters[which]} (${count(which).toLocaleString("en-IN")})` }))}
          className="mt-3"
        />
      ) : null}
      {counts.total > SEARCH_FROM ? (
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.search} aria-label={labels.search} className={cn(fieldClass, "pl-10")} />
        </div>
      ) : null}

      {!listed ? null : shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{fillTemplate(labels.noMatch, { query: search })}</p>
      ) : (
        <div className="mt-3 max-h-[28rem] overflow-y-auto rounded-2xl border border-border">
          <ul className="divide-y divide-border">
            {shown.map((send) => {
              const group = groupOf(send);
              const name = nameOf(send);
              const current = selected === send.email;
              const language = send.locale ? content.booking.languages[send.locale] : null;
              return (
                <li key={send.email} className={cn("flex items-start gap-3 px-3 py-2.5", current && "bg-accent/10")}>
                  <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-subtle font-display text-sm font-semibold text-fg">
                    {(name || send.email).charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 truncate text-sm font-semibold text-fg">{name || send.email}</span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_CLASS[group])}>{labels.statuses[group]}</span>
                      {send.picked ? <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">{labels.picked}</span> : null}
                    </span>
                    {name ? <span className="block truncate text-xs text-muted">{send.email}</span> : null}
                    <span className="block text-xs text-muted">
                      {[send.sentAt ? fillTemplate(labels.sentAt, { time: formatDateTime(send.sentAt, "en", IST) }) : null, language].filter(Boolean).join(" · ")}
                    </span>
                    {group === "failed" && send.error ? <span className="mt-0.5 block text-xs text-rose-700 dark:text-rose-300">{send.error}</span> : null}
                  </span>
                  {group === "sent" || group === "failed" ? (
                    <button
                      type="button"
                      onClick={() => onSelect(current ? null : send)}
                      aria-pressed={current}
                      aria-label={fillTemplate(labels.seeFor, { name: name || send.email })}
                      className={cn(
                        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        current ? "border-accent-ink/40 bg-accent/15 text-accent-ink" : "border-border bg-surface text-fg hover:border-accent-ink/50",
                      )}
                    >
                      {current ? <Mail className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                      {current ? labels.showing : labels.see}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="pb-3">
            <LoadMore shown={shown.length} total={listed.total} more={shown.length < listed.total} loading={loadingMore} onMore={() => void more()} />
          </div>
        </div>
      )}
    </Panel>
  );
}
