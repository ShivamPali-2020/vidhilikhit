import { CalendarDays, CalendarPlus, Info, Video } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { formatDateTime, formatInr, fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountBooking, AccountContent, BookingStatus, Locale } from "@/types";

type AccountBookingsProps = {
  bookings: AccountBooking[];
  content: AccountContent["account"]["bookings"];
  serviceNames: Record<string, string>;
  locale: Locale;
  /** When the list was loaded (splits upcoming from past). */
  now: number;
};

/** Status pill colours: green when it's on, gold while waiting, rose when it isn't happening, grey when done. */
const STATUS_TONES: Record<BookingStatus, string> = {
  held: "bg-accent/15 text-accent-ink",
  awaiting_approval: "bg-accent/15 text-accent-ink",
  confirmed: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  completed: "bg-subtle text-muted",
  no_show: "bg-subtle text-muted",
  declined: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  refund_pending: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  refunded: "bg-subtle text-muted",
  expired: "bg-subtle text-muted",
};

/** Bookings are shown in IST, like the rest of the site. */
const IST = "Asia/Kolkata";

/**
 * The account's bookings: upcoming first (soonest at the top), then past ones
 * (latest first). A confirmed upcoming session shows its Google Meet button.
 */
export function AccountBookings({ bookings, content, serviceNames, locale, now }: AccountBookingsProps) {
  const upcoming = bookings
    .filter((booking) => Date.parse(booking.endsAt) >= now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = bookings.filter((booking) => Date.parse(booking.endsAt) < now);

  return (
    <section aria-labelledby="account-bookings" className="rounded-[2rem] border border-border bg-surface p-5 md:p-7">
      <h2 id="account-bookings" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
        <CalendarDays className="size-5 text-accent-ink" aria-hidden />
        {content.title}
      </h2>

      {bookings.length === 0 ? (
        <div className="mt-5 rounded-2xl bg-subtle px-5 py-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
            <CalendarPlus className="size-6" aria-hidden />
          </span>
          <p className="mt-3 text-fg">{content.empty}</p>
          <ButtonLink href={content.emptyCta.href} locale={locale} className="mt-4">
            {content.emptyCta.label}
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {[...upcoming, ...past].map((booking) => {
            const isUpcoming = upcoming.includes(booking);
            return (
              <li
                key={booking.id}
                className={cn("rounded-2xl border border-border p-4", isUpcoming ? "bg-bg" : "bg-bg/40 opacity-90")}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-fg">{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</p>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONES[booking.status])}>
                    {content.statuses[booking.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-fg">{formatDateTime(booking.startsAt, locale, IST)}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {fillTemplate(content.reference, { reference: booking.reference })} · {formatInr(booking.amountPaise / 100, locale)}
                </p>
                {isUpcoming && booking.status === "confirmed" && booking.meetUrl ? (
                  <a
                    href={booking.meetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Video className="size-4" aria-hidden />
                    {content.join}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <Info className="mt-px size-3.5 shrink-0 text-accent-ink" aria-hidden />
        {content.guestNote}
      </p>
    </section>
  );
}
