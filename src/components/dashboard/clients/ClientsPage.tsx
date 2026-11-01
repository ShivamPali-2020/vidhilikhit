"use client";

import { CalendarClock, ChevronRight, RotateCw, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { clientsFrom } from "@/lib/dashboard/clients";
import { loadBookings } from "@/lib/dashboard/dashboard-data";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ClientSummary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { IST } from "../parts";
import { ChoiceChips } from "../ui/controls";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; clients: ClientSummary[]; now: number };
type Sort = "recent" | "paid" | "sessions";

const SORTS: Record<Sort, (a: ClientSummary, b: ClientSummary) => number> = {
  recent: () => 0,
  paid: (a, b) => (b.paidPaise ?? 0) - (a.paidPaise ?? 0),
  sessions: (a, b) => b.sessions - a.sessions || b.bookings - a.bookings,
};

/**
 * Clients (`/dashboard/clients/`): everyone who booked, by email — sessions,
 * what they paid (owners only), their next or last session — searchable and
 * sortable. Each opens the client's page.
 */
export function ClientsPage() {
  const { content, isOwner } = useDashboard();
  const c = content.clients;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const search = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    let active = true;
    const now = Date.now();
    loadBookings({ limit: 3000 }).then(
      (bookings) => active && setLoad({ status: "ready", clients: clientsFrom(bookings, now), now }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const clients =
    load.status === "ready"
      ? load.clients
          .filter((client) => !search || [client.name, client.email, client.phone].some((field) => field.toLowerCase().includes(search)))
          .sort(SORTS[sort])
      : [];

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
      </div>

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
      ) : clients.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{search ? fillTemplate(c.noMatch, { query }) : c.empty}</p>
      ) : (
        <div>
          <p className="mb-2 text-sm text-muted">{fillTemplate(c.count, { count: clients.length })}</p>
          <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
            {clients.map((client) => (
              <li key={client.email}>
                <Link
                  href={`/dashboard/client/?email=${encodeURIComponent(client.email)}`}
                  className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary font-display font-bold text-on-primary" aria-hidden>
                    {Array.from(client.name)[0]?.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{client.name}</span>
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
        </div>
      )}
    </div>
  );
}
