"use client";

import { CalendarClock, ChevronDown, ChevronRight, Loader2, MailPlus, RotateCw, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { selectClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { loadClientsPage, type ClientAnswerFilter, type ClientSort } from "@/lib/dashboard/clients-data";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { loadRunningPlans } from "@/lib/dashboard/subscriptions-data";
import { createCampaign } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientRow, ClientTypes } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips, PageHeader } from "../ui/controls";
import { Pager, usePaging } from "../ui/Pager";
import { ClientTypeBadges } from "./ClientTypes";
import { PlanBadge } from "../plans/PlanBadge";
import { BadgeSettings } from "./BadgeSettings";
import { TagsManager } from "./TagsManager";
import { useToast } from "../ui/Toaster";

/** The list as loaded for one set of filters (`key`). */
type Load = { key: string; status: "error" } | { key: string; status: "ready"; clients: ClientRow[]; total: number };

const NO_TYPES: ClientTypes = { tags: [], sizes: new Map(), members: new Map(), loyalty: new Map() };

/**
 * Clients (`/dashboard/clients/`): everyone who booked, by email - sessions,
 * what they paid (owners only), their next or last session - searchable and
 * sortable. The database searches, filters, sorts and adds up, and sends one
 * page (25, 50 or 100, page numbers below), so it stays quick with any number
 * of clients. A table on computers, cards on phones.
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
  const [openTool, setOpenTool] = useState<"tags" | "badges" | null>(null);
  /** "" = all types, "loyal", or a tag id. */
  const [type, setType] = useState("");
  const search = useDebounced(query.trim());
  const router = useRouter();
  const toast = useToast();
  const m = c.marketing;
  const answer: ClientAnswerFilter = isOwner ? emails : "all";
  const paging = usePaging("clients");
  const key = [search, sort, answer, type, paging.page, paging.size, attempt].join("|");

  useEffect(() => {
    let active = true;
    loadClientsPage({ query: search, sort, answer, type }, (paging.page - 1) * paging.size, paging.size).then(
      (page) => active && setLoad({ key, status: "ready", clients: page.rows, total: page.total }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, search, sort, answer, type, paging.page, paging.size]);

  /** A change of search, sort or filter starts again at page 1. */
  const refine = <T,>(apply: (value: T) => void) => (value: T) => {
    apply(value);
    if (paging.page !== 1) paging.reset();
  };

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
  // While the next page comes, the last one stays (dimmed), so the table doesn't jump.
  const shown = load?.status === "ready" ? load : null;
  const clients = shown?.clients ?? [];
  // The running plan each shown client has (owners), for the badge on the list.
  const [runningPlans, setRunningPlans] = useState<Map<string, { name: { en: string }; credits: boolean }>>(new Map());
  const shownEmails = clients.map((client) => client.email).join(",");
  useEffect(() => {
    if (!isOwner || shownEmails === "") return;
    let active = true;
    loadRunningPlans(shownEmails.split(",")).then(
      (map) => active && setRunningPlans(map),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [shownEmails, isOwner]);
  const clientHref = (client: ClientRow) => `/dashboard/client/?email=${encodeURIComponent(client.email)}`;
  const sessionsText = (client: ClientRow) => (client.sessions === 0 ? c.noSessions : client.sessions === 1 ? c.sessionsOne : fillTemplate(c.sessions, { count: client.sessions }));
  const activity = (client: ClientRow) =>
    client.upcoming
      ? fillTemplate(c.next, { time: formatDateTime(client.upcoming, "en", IST) })
      : client.lastSession
        ? fillTemplate(c.last, { time: formatDateTime(client.lastSession, "en", IST) })
        : null;
  const showPaid = clients.some((client) => client.paidPaise !== null);
  /** The tick box while choosing clients to email (those who unsubscribed can't be ticked). */
  const tick = (client: ClientRow) =>
    choosing ? (
      <input
        type="checkbox"
        checked={chosen.has(client.email)}
        disabled={saidNo(client)}
        onChange={(event) => pick(client.email, event.target.checked)}
        onClick={(event) => event.stopPropagation()}
        aria-label={saidNo(client) ? `${client.name}: ${m.notSubscribed}` : fillTemplate(m.pick, { name: client.name })}
        className="size-5 accent-primary disabled:opacity-30"
      />
    ) : null;
  const isSubscribed = (client: ClientRow) => client.answer === "yes";
  /** Unsubscribed: can't be chosen for a campaign. */
  const saidNo = (client: ClientRow) => client.answer === "no";
  const tagsOf = (client: ClientRow) => types.tags.filter((tag) => client.tagIds.includes(tag.id));
  const choosable = clients.filter((client) => !saidNo(client));

  const pick = (email: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(email);
    else next.delete(email);
    setChosen(next);
  };

  /** Keeps visible client rows' badges/tags fresh right after assigning or unassigning in a drawer. */
  const syncMembership = (tagId: string, email: string, on: boolean) => {
    const lower = email.toLowerCase();
    setLoad((current) =>
      current?.status === "ready"
        ? {
            ...current,
            clients: current.clients.map((client) => {
              if (client.email.toLowerCase() !== lower) return client;
              const nextIds = on
                ? client.tagIds.includes(tagId)
                  ? client.tagIds
                  : [...client.tagIds, tagId]
                : client.tagIds.filter((id) => id !== tagId);
              return { ...client, tagIds: nextIds };
            }),
          }
        : current,
    );
  };

  const badgeTags = types.tags.filter((tag) => tag.shown);
  const privateTags = types.tags.filter((tag) => !tag.shown);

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
    <div className="space-y-5">
      <PageHeader
        title={c.title}
        text={isOwner ? c.text : c.textTeam}
        actions={
          choosing ? undefined : (
            <>
              <Link href="/dashboard/client/new/" className={buttonClasses({})}>
                <UserPlus className="size-4" aria-hidden />
                {c.addButton}
              </Link>
              {isOwner && clients.length > 0 ? (
                <Button variant="secondary" onClick={() => setChoosing(true)}>
                  <MailPlus className="size-4" aria-hidden />
                  {m.choose}
                </Button>
              ) : null}
            </>
          )
        }
      />

      <div className="space-y-3 rounded-3xl border border-border/85 bg-surface p-3.5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => refine(setQuery)(event.target.value)}
              placeholder={c.search}
              aria-label={c.search}
              className="h-11 w-full rounded-full border border-border bg-bg pl-11 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
            />
          </label>
          <ChoiceChips
            label={c.sort.label}
            value={sort}
            onChange={refine(setSort)}
            choices={[
              { value: "recent", label: c.sort.recent },
              ...(isOwner ? [{ value: "paid" as const, label: c.sort.paid }] : []),
              { value: "sessions", label: c.sort.sessions },
            ]}
          />
        </div>

        {(types.tags.length > 0 || isOwner) ? (
          <div className="flex flex-wrap items-center gap-2.5 border-t border-border/70 pt-3">
            {types.tags.length > 0 ? (
              <span className="relative min-w-0 flex-1 sm:flex-initial">
                <select value={type} onChange={(event) => refine(setType)(event.target.value)} aria-label={c.types.filter} className={cn(selectClass, "h-10 w-full rounded-full pl-4 pr-9 font-medium sm:w-auto sm:max-w-60 sm:text-sm")}>
                  <option value="">{c.types.all}</option>
                  <option value="loyal">{c.types.loyal}</option>
                  {badgeTags.length > 0 && privateTags.length > 0 ? (
                    <>
                      <optgroup label={c.types.badges}>
                        {badgeTags.map((tag) => (
                          <option key={tag.id} value={tag.id}>
                            {tag.label?.en?.trim() || tag.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={c.types.tags}>
                        {privateTags.map((tag) => (
                          <option key={tag.id} value={tag.id}>
                            {tag.name}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  ) : (
                    types.tags.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.shown ? (tag.label?.en?.trim() || tag.name) : tag.name}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              </span>
            ) : null}
            {isOwner ? (
              <ChoiceChips
                label={m.filter.label}
                value={emails}
                onChange={refine(setEmails)}
                choices={[
                  { value: "all", label: m.filter.all },
                  { value: "subscribed", label: m.filter.subscribed },
                  { value: "unsubscribed", label: m.filter.unsubscribed },
                ]}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {isOwner ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <TagsManager
              render="trigger"
              open={openTool === "tags"}
              onToggle={() => setOpenTool(openTool === "tags" ? null : "tags")}
              types={types}
              onChange={setTypes}
              onMembershipChange={syncMembership}
            />
            <BadgeSettings
              render="trigger"
              open={openTool === "badges"}
              onToggle={() => setOpenTool(openTool === "badges" ? null : "badges")}
              types={types}
              onTypes={setTypes}
              onMembershipChange={syncMembership}
              onLoyalChange={() => setAttempt((count) => count + 1)}
            />
          </div>
          {openTool === "tags" ? (
            <TagsManager render="panel" open types={types} onChange={setTypes} onMembershipChange={syncMembership} />
          ) : openTool === "badges" ? (
            <BadgeSettings
              render="panel"
              open
              types={types}
              onTypes={setTypes}
              onMembershipChange={syncMembership}
              onLoyalChange={() => setAttempt((count) => count + 1)}
            />
          ) : null}
        </div>
      ) : null}

      {isOwner && clients.length > 0 && choosing ? (
        <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-accent-ink/40 bg-accent/[0.06] p-3 pl-4">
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
        </div>
      ) : null}

      {!shown && current?.status !== "error" ? (
        <p role="status" className="py-16 text-center text-muted">
          {c.loading}
        </p>
      ) : current?.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : clients.length === 0 || !shown ? (
        <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{search ? fillTemplate(c.noMatch, { query: search }) : c.empty}</p>
      ) : (
        <div aria-busy={!current} className={cn("transition-opacity", !current && "opacity-60")}>
          <p className="mb-2 text-sm text-muted">{fillTemplate(c.count, { count: shown.total.toLocaleString("en-IN") })}</p>

          {/* Computers: a table; the whole row opens the client (the name is its link, for the keyboard). */}
          <div className="hidden overflow-hidden rounded-3xl border border-border/85 bg-surface shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] lg:block">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-border bg-subtle/60 text-xs font-semibold uppercase tracking-wide text-muted">
                <tr>
                  {choosing ? <th scope="col" className="w-12 py-3 pl-5" aria-hidden /> : null}
                  <th scope="col" className="px-5 py-3">{c.columns.client}</th>
                  <th scope="col" className="w-[14%] px-3 py-3">{c.columns.sessions}</th>
                  {showPaid ? <th scope="col" className="w-[12%] px-3 py-3 text-right">{c.columns.paid}</th> : null}
                  <th scope="col" className="w-[24%] px-3 py-3">{c.columns.activity}</th>
                  <th scope="col" className="w-10 py-3" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clients.map((client) => (
                  <tr key={client.email} onClick={() => router.push(clientHref(client))} className="cursor-pointer align-middle transition-colors hover:bg-subtle/60">
                    {choosing ? <td className="py-3 pl-5" title={saidNo(client) ? m.notSubscribed : undefined}>{tick(client)}</td> : null}
                    <td className="px-5 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-bold text-on-primary" aria-hidden>
                          {Array.from(client.name)[0]?.toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <Link href={clientHref(client)} onClick={(event) => event.stopPropagation()} className="truncate font-semibold text-fg hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                              {client.name}
                            </Link>
                            {runningPlans.get(client.email) ? <PlanBadge name={runningPlans.get(client.email)!.name.en} credits={runningPlans.get(client.email)!.credits} compact /> : null}
                            {isSubscribed(client) ? <span className="shrink-0 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">{m.subscribed}</span> : null}
                            <ClientTypeBadges loyal={client.loyal} tags={tagsOf(client)} labels={c.types} />
                          </span>
                          <span className="block truncate text-xs text-muted">{client.email}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-fg">{sessionsText(client)}</td>
                    {showPaid ? <td className="px-3 py-3 text-right font-semibold tabular-nums text-fg">{client.paidPaise === null ? null : formatPaise(client.paidPaise, "en")}</td> : null}
                    <td className={cn("px-3 py-3 text-xs", client.upcoming ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-muted")}>
                      {activity(client) ? (
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                          {activity(client)}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3">
                      <ChevronRight className="size-4 text-muted" aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones & compact tablets: cards. */}
          <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border/85 bg-surface shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] lg:hidden">
            {clients.map((client) => (
              <li key={client.email} className="flex items-center">
                {choosing ? (
                  <label className="grid shrink-0 place-items-center self-stretch pl-4" title={saidNo(client) ? m.notSubscribed : undefined}>
                    {tick(client)}
                  </label>
                ) : null}
                <Link href={clientHref(client)} className="group flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-on-primary" aria-hidden>
                    {Array.from(client.name)[0]?.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-semibold text-fg">{client.name}</span>
                      {runningPlans.get(client.email) ? <PlanBadge name={runningPlans.get(client.email)!.name.en} credits={runningPlans.get(client.email)!.credits} compact /> : null}
                      {isSubscribed(client) ? <span className="shrink-0 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">{m.subscribed}</span> : null}
                      <ClientTypeBadges loyal={client.loyal} tags={tagsOf(client)} labels={c.types} />
                    </span>
                    <span className="block truncate text-sm text-muted">{client.email}</span>
                    <span className="block text-xs tabular-nums text-muted">
                      {client.paidPaise === null ? null : `${formatPaise(client.paidPaise, "en")} · `}
                      {sessionsText(client)}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>

          <Pager page={paging.page} size={paging.size} total={shown.total} onPage={paging.setPage} onSize={paging.setSize} />
        </div>
      )}
    </div>
  );
}
