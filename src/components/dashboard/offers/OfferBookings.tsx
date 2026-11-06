"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadOfferBookings } from "@/lib/dashboard/dashboard-data";
import { fillTemplate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST, StatusPill } from "../parts";
import { LoadMore } from "../ui/LoadMore";

/** How many show first; **Load more** adds a page at a time. */
const FIRST = 6;

/**
 * The bookings made with one offer, newest first: who, when, where each
 * stands, what it took off and what they paid; each opens the booking.
 * Cancelled and declined ones show too (they gave their use back). Read from
 * the database a few at a time (`loadOfferBookings`), however many there are.
 */
export function OfferBookings({ offerId, labels }: { offerId: string; labels: DashboardContent["offers"]["editor"]["usedBy"] }) {
  const { content } = useDashboard();
  const [list, setList] = useState<{ offerId: string; bookings: DashboardBooking[]; total: number } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    loadOfferBookings(offerId, 0, FIRST).then(
      ({ rows, total }) => active && setList({ offerId, bookings: rows, total }),
      () => active && setList({ offerId, bookings: [], total: 0 }),
    );
    return () => {
      active = false;
    };
  }, [offerId]);

  const more = async () => {
    if (!list) return;
    setLoadingMore(true);
    try {
      const page = await loadOfferBookings(offerId, list.bookings.length);
      setList((latest) => (latest?.offerId === offerId ? { ...latest, bookings: [...latest.bookings, ...page.rows], total: page.total } : latest));
    } finally {
      setLoadingMore(false);
    }
  };

  if (!list || list.offerId !== offerId) return null;
  if (list.bookings.length === 0) return <p className="mt-3 text-sm text-muted">{labels.empty}</p>;
  const shown = list.bookings;
  return (
    <div className="mt-3">
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
        {shown.map((booking) => (
          <li key={booking.id}>
            <Link
              href={`/dashboard/booking/?id=${booking.id}`}
              className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:bg-subtle focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 truncate text-sm font-semibold text-fg">{booking.contactName}</span>
                  <StatusPill status={booking.status} labels={content.booking.statuses} />
                </span>
                <span className="block text-xs text-muted">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</span>
              </span>
              <span className="shrink-0 text-right text-xs tabular-nums">
                {booking.price?.offerDiscountPaise ? (
                  <span className="block font-semibold text-emerald-800 dark:text-emerald-300">−{formatPaise(booking.price.offerDiscountPaise, "en")}</span>
                ) : null}
                {booking.amountPaise !== null ? (
                  <span className="block text-muted">{booking.amountPaise === 0 ? labels.free : fillTemplate(labels.paid, { amount: formatPaise(booking.amountPaise, "en") })}</span>
                ) : null}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <LoadMore shown={shown.length} total={list.total} more={shown.length < list.total} loading={loadingMore} onMore={() => void more()} />
    </div>
  );
}
