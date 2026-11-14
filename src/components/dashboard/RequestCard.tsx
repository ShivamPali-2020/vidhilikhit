"use client";

import { AlertTriangle, ChevronRight, Clock, Users } from "lucide-react";
import Link from "next/link";
import { fillTemplate, formatWeekdayDateTime } from "@/lib/format";
import type { DashboardBooking, RequestStanding } from "@/types";
import { BookingActions, type ActionResult } from "./BookingActions";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { amountLabel, BookingFacts, ContactLinks, ComboMark, dotted, IST } from "./parts";

/** The chips under a request's time: its deadline, a clash with a confirmed session, other requests for the time. */
export function StandingChips({ booking, standing, labels }: { booking: DashboardBooking; standing: RequestStanding; labels: DashboardContent["booking"] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {booking.confirmBy ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent-ink">
          <Clock className="size-3.5" aria-hidden />
          {fillTemplate(labels.confirmBy, { deadline: formatWeekdayDateTime(booking.confirmBy, "en", IST) })}
        </span>
      ) : null}
      {standing.takenBy ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/10 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:text-rose-300">
          <AlertTriangle className="size-3.5" aria-hidden />
          {fillTemplate(labels.taken, { name: standing.takenBy.contactName })}
        </span>
      ) : null}
      {standing.others.length > 0 ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-fg">
          <Users className="size-3.5 text-accent-ink" aria-hidden />
          {standing.others.length === 1 ? labels.othersOne : fillTemplate(labels.othersMany, { count: standing.others.length })}
        </span>
      ) : null}
    </div>
  );
}

/**
 * A request on the home page: who, what and when, how its time stands
 * (deadline, already taken, other requests), what the client shared, ways to
 * reach them, and the actions - all without leaving the page.
 */
export function RequestCard({
  booking,
  standing,
  serviceName,
  now,
  onDone,
}: {
  booking: DashboardBooking;
  standing: RequestStanding;
  serviceName: string;
  now: number;
  onDone: (result: ActionResult) => void;
}) {
  const { content } = useDashboard();
  const b = content.booking;
  return (
    <li className="rounded-3xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-fg">{booking.contactName}</p>
          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted">
            {booking.combo ? <ComboMark compact label={fillTemplate(content.common.comboMark, { count: booking.combo.consultations })} /> : null}
            <span className="min-w-0">{dotted(serviceName, amountLabel(booking, content.booking.payment.free))}</span>
          </p>
        </div>
        <Link
          href={`/dashboard/booking/?id=${booking.id}`}
          className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full px-3 text-sm font-medium text-accent-ink transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {b.actions.details}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <p className="mt-3 font-display text-xl font-semibold text-fg">{formatWeekdayDateTime(booking.startsAt, "en", IST)}</p>
      <div className="mt-2">
        <StandingChips booking={booking} standing={standing} labels={b} />
      </div>
      {standing.takenBy ? <p className="mt-2 text-sm text-muted">{fillTemplate(b.takenText, { name: standing.takenBy.contactName })}</p> : null}
      <div className="mt-4">
        <BookingFacts booking={booking} labels={b.details} />
      </div>
      <div className="mt-4">
        <ContactLinks booking={booking} labels={b.contact} />
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <BookingActions booking={booking} takenBy={standing.takenBy} onDone={onDone} now={now} />
      </div>
    </li>
  );
}
