"use client";

import { ChevronRight, Loader2, Plus, RotateCw, Search, Tag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { fieldClass } from "@/components/common/form/styles";
import { useDebounced } from "@/hooks/use-debounced";
import { loadBookingCounts, loadBookingsPage, type BookingsTab } from "@/lib/dashboard/dashboard-data";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { DashboardBooking } from "@/types";
import { useDashboard } from "./DashboardShell";
import { amountLabel, ComboMark, dotted, IST, StatusPill } from "./parts";
import { Pager, usePaging } from "./ui/Pager";

type Tab = BookingsTab;

const TABS: readonly Tab[] = ["requests", "upcoming", "past", "closed"];

/** A page as loaded for one tab or search, page and size (`key`). */
type Load = { key: string; status: "error" } | { key: string; status: "ready"; bookings: DashboardBooking[]; total: number };

/** The coupons a booking used, as one line ("Diwali offer · DIWALI + HDFC offer"), or null. */
const couponsOf = (booking: DashboardBooking) => [booking.offerLabel, booking.gatewayOffer].filter(Boolean).join(" + ") || null;

function CouponChip({ text }: { text: string }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
      <Tag className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * Every paid booking, in four tabs (requests, upcoming, past, cancelled) with
 * a count on each, and a search across all of them (name, email, phone,
 * reference, coupon). The title, search and tabs stay at the top while the
 * list scrolls. On computers the bookings are a table; on phones, cards.
 * The database sorts, searches and counts and sends one page (25, 50 or 100
 * rows, remembered on the device) with the page numbers below, so it stays
 * quick with any number of bookings. Each row opens the booking. The tab and
 * page are kept in the address (`?tab=`, `?page=`), so going back returns to them.
 */
export function BookingsList({ serviceNames }: { serviceNames: Record<string, string> }) {
  const { content } = useDashboard();
  const t = content.bookings;
  const router = useRouter();
  const [load, setLoad] = useState<Load | null>(null);
  const [counts, setCounts] = useState<Record<Tab, number> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("requests");
  const [query, setQuery] = useState("");
  const paging = usePaging("bookings");
  const search = useDebounced(query.trim());
  const searching = search.length > 0;
  const key = [searching ? "search" : tab, search, paging.page, paging.size, attempt].join("|");

  // This page of the tab or search.
  useEffect(() => {
    let active = true;
    loadBookingsPage({ tab, query: search, offset: (paging.page - 1) * paging.size, limit: paging.size }).then(
      ({ rows, total }) => active && setLoad({ key, status: "ready", bookings: rows, total }),
      () => active && setLoad({ key, status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [key, tab, search, paging.page, paging.size]);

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
    paging.reset();
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("page");
    window.history.replaceState(null, "", url.toString());
  };
  const type = (value: string) => {
    setQuery(value);
    if (paging.page !== 1) paging.reset();
  };

  const current = load?.key === key ? load : null;
  // While the next page comes, the last one stays (dimmed), so the table doesn't jump.
  const shown = load?.status === "ready" ? load : null;
  const href = (booking: DashboardBooking) => `/dashboard/booking/?id=${booking.id}`;
  const showAmounts = shown?.status === "ready" && shown.bookings.some((booking) => amountLabel(booking, content.booking.payment.free) !== null);

  const heading = (
    <>
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold text-fg lg:text-3xl">{t.title}</h1>
        <p className="mt-1 hidden text-sm text-muted sm:block">{t.text}</p>
      </div>
      <Link href="/dashboard/booking/new/" className={buttonClasses()}>
        <Plus className="size-4" aria-hidden />
        {t.new}
      </Link>
    </>
  );

  return (
    <div>
      {/* Phones: the title scrolls away, so the pinned part stays small. */}
      <div className="flex flex-wrap items-end justify-between gap-3 lg:hidden">{heading}</div>
      {/* Search and tabs (and on computers the title) stay at the top, under the phone's bar, while the list scrolls. */}
      <div className="sticky top-14 z-20 -mx-4 border-b border-border/60 bg-bg/95 px-4 pb-3 pt-3 backdrop-blur lg:-mx-8 lg:top-0 lg:px-8 lg:pt-6">
        <div className="hidden flex-wrap items-end justify-between gap-3 lg:flex">{heading}</div>

        <div className="relative lg:mt-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          {current === null && load !== null && searching ? (
            <Loader2 className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />
          ) : null}
          <input type="search" value={query} onChange={(event) => type(event.target.value)} placeholder={t.search} aria-label={t.search} className={cn(fieldClass, "mt-0 pl-10")} />
        </div>

        {!searching ? (
          <div role="tablist" aria-label={t.title} className="mt-3 grid grid-cols-4 gap-1 rounded-3xl bg-subtle p-1 sm:flex sm:rounded-full">
            {TABS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={tab === item}
                onClick={() => choose(item)}
                className={cn(
                  // Phones: the count under the name, so all four fit; wider screens: side by side.
                  "inline-flex h-12 min-w-0 flex-1 flex-col items-center justify-center whitespace-nowrap rounded-2xl px-1 text-[13px] font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-10 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3 sm:text-sm",
                  tab === item ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                {t.tabs[item]}
                {counts ? (
                  <span className={cn("rounded-full px-1 text-[11px] tabular-nums sm:px-1.5 sm:text-xs", item === "requests" && counts[item] > 0 ? "bg-accent/20 text-accent-ink" : "text-muted")}>
                    {counts[item].toLocaleString("en-IN")}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {current?.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : !shown ? (
          <p role="status" className="py-12 text-center text-muted">
            {t.loading}
          </p>
        ) : shown.status === "ready" && shown.bookings.length === 0 && current ? (
          <p className="rounded-3xl border border-dashed border-border px-5 py-10 text-center text-muted">{searching ? fillTemplate(t.noMatch, { query: search }) : t.empty}</p>
        ) : shown.status === "ready" ? (
          <div aria-busy={!current} className={cn("transition-opacity", !current && "opacity-60")}>
            {/* Computers: a table; the whole row opens the booking (the name is its link, for the keyboard). */}
            <div className="hidden overflow-hidden rounded-3xl border border-border bg-surface md:block">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="border-b border-border bg-subtle/60 text-xs font-semibold uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="w-[26%] px-5 py-3">{t.columns.client}</th>
                    <th scope="col" className="w-[19%] px-3 py-3">{t.columns.when}</th>
                    <th scope="col" className="px-3 py-3">{t.columns.consultation}</th>
                    <th scope="col" className="w-[15%] px-3 py-3">{t.columns.status}</th>
                    {showAmounts ? <th scope="col" className="w-[10%] px-3 py-3 text-right">{t.columns.amount}</th> : null}
                    <th scope="col" className="w-[12%] px-3 py-3">{t.columns.reference}</th>
                    <th scope="col" className="w-10 py-3" aria-hidden />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shown.bookings.map((booking) => {
                    const coupons = couponsOf(booking);
                    return (
                      <tr key={booking.id} onClick={() => router.push(href(booking))} className="cursor-pointer align-middle transition-colors hover:bg-subtle/60">
                        <td className="px-5 py-3">
                          <Link href={href(booking)} className="block truncate font-semibold text-fg hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={(event) => event.stopPropagation()}>
                            {booking.contactName}
                          </Link>
                          <span className="block truncate text-xs text-muted">{booking.contactEmail}</span>
                        </td>
                        <td className="px-3 py-3 text-fg">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</td>
                        <td className="px-3 py-3">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {booking.combo ? <ComboMark compact label={fillTemplate(content.common.comboShort, { count: booking.combo.consultations })} /> : null}
                            <span className="truncate text-fg">{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</span>
                          </span>
                          {coupons ? <span className="mt-1 flex"><CouponChip text={coupons} /></span> : null}
                        </td>
                        <td className="px-3 py-3">
                          <StatusPill status={booking.status} labels={content.booking.statuses} />
                        </td>
                        {showAmounts ? <td className="px-3 py-3 text-right tabular-nums text-fg">{amountLabel(booking, content.booking.payment.free)}</td> : null}
                        <td className="px-3 py-3 font-mono text-xs text-muted">{booking.reference}</td>
                        <td className="py-3 pr-3">
                          <ChevronRight className="size-4 text-muted" aria-hidden />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Phones: cards. */}
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface md:hidden">
              {shown.bookings.map((booking) => {
                const coupons = couponsOf(booking);
                return (
                  <li key={booking.id}>
                    <Link href={href(booking)} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate font-semibold text-fg">{booking.contactName}</span>
                          <StatusPill status={booking.status} labels={content.booking.statuses} />
                          {booking.combo ? <ComboMark compact label={fillTemplate(content.common.comboShort, { count: booking.combo.consultations })} /> : null}
                          {coupons ? <CouponChip text={coupons} /> : null}
                        </div>
                        <p className="mt-0.5 text-sm text-fg">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</p>
                        <p className="truncate text-sm text-muted">
                          {dotted(serviceNames[booking.serviceSlug] ?? booking.serviceSlug, amountLabel(booking, content.booking.payment.free), booking.reference)}
                        </p>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Pager page={paging.page} size={paging.size} total={shown.total} onPage={paging.setPage} onSize={paging.setSize} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
