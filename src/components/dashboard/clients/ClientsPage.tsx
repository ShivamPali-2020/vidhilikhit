"use client";

import { CalendarClock, ChevronDown, ChevronRight, Loader2, MailPlus, RotateCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { selectClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { loadClientsPage, type ClientAnswerFilter, type ClientSort } from "@/lib/dashboard/clients-data";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { createCampaign } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientRow, ClientTypes } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips } from "../ui/controls";
import { LoadMore } from "../ui/LoadMore";
import { ClientTypeBadges } from "./ClientTypes";
import { TagsManager } from "./TagsManager";
import { useToast } from "../ui/Toaster";

/** The list as loaded for one set of filters (`key`). */
type Load = { key: string; status: "error" } | { key: string; status: "ready"; clients: ClientRow[]; total: number };

const NO_TYPES: ClientTypes = { tags: [], sizes: new Map(), members: new Map(), loyalty: new Map() };

/**
 * Clients (`/dashboard/clients/`): everyone who booked, by email — sessions,
 * what they paid (owners only), their next or last session — searchable and
 * sortable. The database searches, filters, sorts and adds up, and sends 50
 * at a time (**Load more**), so it stays quick with any number of clients.
 * Each opens the client's page. Owners also see who gets marketing emails (a
 * filter and a label), and can choose clients (subscribed or not; never
 * anyone who unsubscribed) to write them a campaign. Everyone sees each
 * client's type (Loyal, tags) and can filter by it; owners manage the tags
 * (`TagsManager`).
 */
export function ClientsPage() {
  const { content, isOwner } = useDashboard();
  const c = content.clients;
  const [load, setLoad] = useState<Load | null>(null);
  const [types, setTypes] = useState<ClientTypes>(NO_TYPES);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ClientSort>("recent");
  const [emails, setEmails] = useState<ClientAnswerFilter>("all");
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [opening, setOpening] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  /** "" = all types, "loyal", or a tag id. */
  const [type, setType] = useState("");
  const search = useDebounced(query.trim());
  const router = useRouter();
  const toast = useToast();
  const m = c.marketing;
  const answer: ClientAnswerFilter = isOwner ? emails : "all";
  const filters = { query: search, sort, answer, type };
  const key = [search, sort, answer, type, attempt].join("|");

  useEffect(() => {
    let active = true;
    loadClientsPage({ query: search, sort, answer, type }).then(
      (page) => active && setLoad({ key, status: "ready", clients: page.rows, total: page.total }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, search, sort, answer, type]);

  // The tags (names and sizes), for the filter, the badges and the tags manager.
  useEffect(() => {
    let active = true;
    loadClientTypes().then(
      (next) => active && setTypes(next),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const current = load?.key === key ? load : null;
  const clients = current?.status === "ready" ? current.clients : [];
  const isSubscribed = (client: ClientRow) => client.answer === "yes";
  /** Unsubscribed: can't be chosen for a campaign. */
  const saidNo = (client: ClientRow) => client.answer === "no";
  const tagsOf = (client: ClientRow) => types.tags.filter((tag) => client.tagIds.includes(tag.id));
  const choosable = clients.filter((client) => !saidNo(client));

  const more = async () => {
    if (current?.status !== "ready") return;
    setLoadingMore(true);
    try {
      const page = await loadClientsPage(filters, current.clients.length);
      setLoad((latest) => (latest?.key === key && latest.status === "ready" ? { ...latest, clients: [...latest.clients, ...page.rows], total: page.total } : latest));
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  const pick = (email: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(email);
    else next.delete(email);
    setChosen(next);
  };

  /** A new campaign for the chosen clients, opened in its editor. */
  const write = async () => {
    setOpening(true);
    try {
      router.push(`/dashboard/campaign/?id=${await createCampaign({ audience: "chosen", chosen: [...chosen] })}`);
    } catch {
      toast({ text: content.common.error, tone: "error" });
      setOpening(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold text-fg">{c.title}</h1>
        <p className="mt-1 max-w-2xl text-muted">{isOwner ? c.text : c.textTeam}</p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-64">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={c.search}
            aria-label={c.search}
            className="h-12 w-full rounded-full border border-border bg-surface pl-11 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </label>
        <ChoiceChips
          label={c.sort.label}
          value={sort}
          onChange={setSort}
          choices={[
            { value: "recent", label: c.sort.recent },
            ...(isOwner ? [{ value: "paid" as const, label: c.sort.paid }] : []),
            { value: "sessions", label: c.sort.sessions },
          ]}
        />
        {types.tags.length > 0 ? (
          <span className="relative min-w-0">
            <select value={type} onChange={(event) => setType(event.target.value)} aria-label={c.types.filter} className={cn(selectClass, "h-10 w-auto max-w-56 rounded-full pl-4 pr-9 font-medium sm:text-sm")}>
              <option value="">{c.types.all}</option>
              <option value="loyal">{c.types.loyal}</option>
              {types.tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          </span>
        ) : null}
        {isOwner ? (
          <ChoiceChips
            label={m.filter.label}
            value={emails}
            onChange={setEmails}
            choices={[
              { value: "all", label: m.filter.all },
              { value: "subscribed", label: m.filter.subscribed },
              { value: "unsubscribed", label: m.filter.unsubscribed },
            ]}
          />
        ) : null}
      </div>

      {isOwner ? <TagsManager types={types} onChange={setTypes} /> : null}

      {isOwner && clients.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-border bg-surface p-3 pl-4">
          {choosing ? (
            <>
              <p className="min-w-0 flex-1 basis-40 text-sm font-semibold text-fg">{chosen.size === 1 ? m.chosenOne : fillTemplate(m.chosen, { count: chosen.size })}</p>
              <Button variant="ghost" className="h-9 px-3" onClick={() => setChosen(new Set([...chosen, ...choosable.map((client) => client.email)]))}>
                {m.chooseAll}
              </Button>
              {chosen.size > 0 ? (
                <Button variant="ghost" className="h-9 px-3" onClick={() => setChosen(new Set())}>
                  {m.clear}
                </Button>
              ) : null}
              <Button className="h-9 px-4" disabled={chosen.size === 0 || opening} onClick={write}>
                {opening ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MailPlus className="size-4" aria-hidden />}
                {opening ? m.opening : m.write}
              </Button>
              <Button variant="secondary" className="h-9 px-4" onClick={() => setChoosing(false)}>
                {m.done}
              </Button>
            </>
          ) : (
            <Button variant="secondary" className="h-9 px-4" onClick={() => setChoosing(true)}>
              <MailPlus className="size-4" aria-hidden />
              {m.choose}
            </Button>
          )}
        </div>
      ) : null}

      {!current ? (
        <p role="status" className="py-16 text-center text-muted">
          {c.loading}
        </p>
      ) : current.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : clients.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{search ? fillTemplate(c.noMatch, { query: search }) : c.empty}</p>
      ) : (
        <div>
          <p className="mb-2 text-sm text-muted">{fillTemplate(c.count, { count: current.total.toLocaleString("en-IN") })}</p>
          <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
            {clients.map((client) => (
              <li key={client.email} className="flex items-center">
                {choosing ? (
                  <label className="grid shrink-0 place-items-center self-stretch pl-4 sm:pl-5" title={saidNo(client) ? m.notSubscribed : undefined}>
                    <input
                      type="checkbox"
                      checked={chosen.has(client.email)}
                      disabled={saidNo(client)}
                      onChange={(event) => pick(client.email, event.target.checked)}
                      aria-label={saidNo(client) ? `${client.name}: ${m.notSubscribed}` : fillTemplate(m.pick, { name: client.name })}
                      className="size-5 accent-primary disabled:opacity-30"
                    />
                  </label>
                ) : null}
                <Link
                  href={`/dashboard/client/?email=${encodeURIComponent(client.email)}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-on-primary" aria-hidden>
                    {Array.from(client.name)[0]?.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-semibold text-fg">{client.name}</span>
                      {isSubscribed(client) ? <span className="shrink-0 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">{m.subscribed}</span> : null}
                      <ClientTypeBadges loyal={client.loyal} tags={tagsOf(client)} labels={c.types} />
                    </span>
                    <span className="block truncate text-sm text-muted">{client.email}</span>
                    <span className="block text-xs tabular-nums text-muted sm:hidden">
                      {client.paidPaise === null ? null : `${formatPaise(client.paidPaise, "en")} · `}
                      {client.sessions === 0 ? c.noSessions : client.sessions === 1 ? c.sessionsOne : fillTemplate(c.sessions, { count: client.sessions })}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-right text-sm sm:block">
                    {client.paidPaise === null ? null : <span className="block font-semibold tabular-nums text-fg">{formatPaise(client.paidPaise, "en")}</span>}
                    <span className="block text-xs text-muted">
                      {client.sessions === 0 ? c.noSessions : client.sessions === 1 ? c.sessionsOne : fillTemplate(c.sessions, { count: client.sessions })}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "hidden w-44 shrink-0 items-center gap-1.5 text-xs md:flex",
                      client.upcoming ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-muted",
                    )}
                  >
                    {client.upcoming || client.lastSession ? <CalendarClock className="size-3.5 shrink-0" aria-hidden /> : null}
                    {client.upcoming
                      ? fillTemplate(c.next, { time: formatDateTime(client.upcoming, "en", IST) })
                      : client.lastSession
                        ? fillTemplate(c.last, { time: formatDateTime(client.lastSession, "en", IST) })
                        : null}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <LoadMore shown={clients.length} total={current.total} more={clients.length < current.total} loading={loadingMore} onMore={() => void more()} />
        </div>
      )}
    </div>
  );
}
