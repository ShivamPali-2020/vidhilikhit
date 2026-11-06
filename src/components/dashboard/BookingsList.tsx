"use client";

import { ChevronRight, Plus, RotateCw, Search, Tag } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { loadBookingCounts, loadBookingsPage, type BookingsCursor, type BookingsTab } from "@/lib/dashboard/dashboard-data";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking } from "@/types";
import { useDashboard } from "./DashboardShell";
import { amountLabel, dotted, IST, StatusPill } from "./parts";
import { LoadMore } from "./ui/LoadMore";

type Tab = BookingsTab;

const TABS: readonly Tab[] = ["requests", "upcoming", "past", "closed"];

/** A list as loaded for one tab or search (`key`), with where its next page starts. */
type Load = { key: string; status: "error" } | { key: string; status: "ready"; bookings: DashboardBooking[]; next: BookingsCursor | null };

/**
 * Every paid booking, in four tabs (requests, upcoming, past, cancelled) with
 * a count on each, and a search across all of them (name, email, phone,
 * reference, coupon). The database sorts, searches and counts, and sends 50
 * at a time (**Load more** for the next), so it stays quick with any number
 * of bookings. Each row opens the booking. The tab is kept in the address
 * (`?tab=`), so going back returns to it.
 */
export function BookingsList({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const t = content.bookings;
  const [load, setLoad] = useState<Load | null>(null);
  const [counts, setCounts] = useState<Record<Tab, number> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("requests");
  const [query, setQuery] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const search = useDebounced(query.trim());
  const searching = search.length > 0;
  const key = `${searching ? "search" : tab}|${search}|${attempt}`;

  // The first page of this tab or search.
  useEffect(() => {
    let active = true;
    loadBookingsPage({ tab, query: search }).then(
      ({ bookings, next }) => active && setLoad({ key, status: "ready", bookings, next }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, tab, search]);

  // Each tab's count.
  useEffect(() => {
    let active = true;
    loadBookingCounts().then(
      (next) => active && setCounts(next),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const readTab = useEffectEvent(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    const found = TABS.find((item) => item === wanted);
    if (found) setTab(found);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readTab());
    return () => cancelAnimationFrame(frame);
  }, []);

  const choose = (next: Tab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
  };

  const current = load?.key === key ? load : null;
  const shown = current?.status === "ready" ? current.bookings : [];

  const more = async () => {
    if (current?.status !== "ready" || !current.next) return;
    setLoadingMore(true);
    try {
      const page = await loadBookingsPage({ tab, query: search, after: current.next });
      setLoad((latest) => (latest?.key === key && latest.status === "ready" ? { ...latest, bookings: [...latest.bookings, ...page.bookings], next: page.next } : latest));
    } catch {
      setLoad({ key, status: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold text-fg">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.text}</p>
        </div>
        <Link href="/dashboard/booking/new/" className={buttonClasses()}>
          <Plus className="size-4" aria-hidden />
          {t.new}
        </Link>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.search}
          aria-label={t.search}
          className={cn(fieldClass, "pl-10")}
        />
      </div>

      {!searching ? (
        <div role="tablist" aria-label={t.title} className="flex gap-1 overflow-x-auto rounded-full bg-subtle p-1 [scrollbar-width:none]">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => choose(item)}
              className={cn(
                "inline-flex h-10 shrink-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                tab === item ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              {t.tabs[item]}
              {counts ? (
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", item === "requests" && counts[item] > 0 ? "bg-accent/20 text-accent-ink" : "text-muted")}>
                  {counts[item].toLocaleString("en-IN")}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {!current ? (
        <p role="status" className="py-12 text-center text-muted">
          {t.loading}
        </p>
      ) : null}
      {current?.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : null}

      {current?.status === "ready" ? (
        shown.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-muted">
            {searching ? fillTemplate(t.noMatch, { query: search }) : t.empty}
          </p>
        ) : (
          <div>
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {shown.map((booking) => (
                <li key={booking.id}>
                  <Link
                    href={`/dashboard/booking/?id=${booking.id}`}
                    className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate font-semibold text-fg">{booking.contactName}</span>
                        <StatusPill status={booking.status} labels={content.booking.statuses} />
                        {booking.offerLabel || booking.gatewayOffer ? (
                          <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            <Tag className="size-3 shrink-0" aria-hidden />
                            <span className="truncate">{[booking.offerLabel, booking.gatewayOffer].filter(Boolean).join(" + ")}</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-sm text-fg">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</p>
                      <p className="truncate text-sm text-muted">
                        {dotted(serviceNames[booking.serviceSlug] ?? booking.serviceSlug, amountLabel(booking, content.booking.payment.free), booking.reference)}
                      </p>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <LoadMore shown={shown.length} total={searching || !counts ? null : counts[tab]} more={current.next !== null} loading={loadingMore} onMore={() => void more()} />
          </div>
        )
      ) : null}
    </div>
  );
}
