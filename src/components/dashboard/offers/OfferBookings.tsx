"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { fillTemplate, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { IST, StatusPill } from "../parts";

/** How many show before "Show all". */
const FIRST = 6;

/**
 * The bookings made with one offer, newest first: who, when, where each
 * stands, what it took off and what they paid; each opens the booking.
 * Cancelled and declined ones show too (they gave their use back).
 */
export function OfferBookings({ bookings, labels }: { bookings: DashboardBooking[]; labels: DashboardContent["offers"]["editor"]["usedBy"] }) {
  const { content } = useDashboard();
  const [all, setAll] = useState(false);
  if (bookings.length === 0) return <p className="mt-3 text-sm text-muted">{labels.empty}</p>;
  const shown = all ? bookings : bookings.slice(0, FIRST);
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
      {bookings.length > FIRST ? (
        <button
          type="button"
          onClick={() => setAll((value) => !value)}
          className="mt-2 rounded-full px-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {all ? labels.fewer : fillTemplate(labels.all, { count: bookings.length })}
        </button>
      ) : null}
    </div>
  );
}
