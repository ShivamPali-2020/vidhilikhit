"use client";

import { CalendarDays, CalendarPlus, ChevronRight, Info, Layers, Loader2, MessageCircle, Paperclip, PenLine, Sparkles, Video } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { NoteView } from "@/components/common/NoteView";
import { bookingConfig } from "@/config/booking.config";
import { api } from "@/lib/api/client";
import { whatsappHref } from "@/lib/booking";
import { cancellationTerms } from "@/lib/booking-rules/refunds";
import { fillTemplate, formatDateTime, formatInr, formatPaise } from "@/lib/format";
import { joinWords } from "@/lib/booking-rules/meet";
import { cn } from "@/lib/utils/cn";
import type { AccountBooking, AccountContent, BookingStatus, Locale, PublicBooking, UiDictionary } from "@/types";
import { EditBookingDetails } from "./EditBookingDetails";

type AccountBookingsProps = {
  bookings: AccountBooking[];
  content: AccountContent["account"]["bookings"];
  serviceNames: Record<string, string>;
  locale: Locale;
  /** When the list was loaded (splits upcoming from past, and sets what a cancellation returns). */
  now: number;
  /** The visitor's access token, for cancelling. */
  token: string;
  /** A booking changed (cancelled, or its details). */
  onChange: (booking: AccountBooking) => void;
  /** For changing details: the birth details' and phone field's labels. */
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
};

/** Status pill colours: green when it's on, gold while waiting, rose when it isn't happening, grey when done. */
const STATUS_TONES: Record<BookingStatus, string> = {
  held: "bg-accent/15 text-accent-ink",
  awaiting_approval: "bg-accent/15 text-accent-ink",
  confirmed: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  completed: "bg-subtle text-muted",
  no_show: "bg-subtle text-muted",
  declined: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  cancelled: "bg-subtle text-muted",
  refund_pending: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
  refunded: "bg-subtle text-muted",
  expired: "bg-subtle text-muted",
};

/** Bookings are shown in IST, like the rest of the site. */
const IST = "Asia/Kolkata";

/** The booking with what the backend now says about it. */
const merged = (booking: AccountBooking, updated: PublicBooking): AccountBooking => ({
  ...booking,
  status: updated.status,
  meetUrl: updated.meetUrl,
  confirmBy: updated.confirmBy,
  payment: updated.payment,
  payBy: updated.payLink ? updated.holdExpiresAt : null,
});

/** What offers saved on a booking ("Diwali offer · DIWALI saved you ₹500"). */
const savedLabel = (booking: AccountBooking, labels: AccountContent["account"]["bookings"]["payment"], locale: Locale): string | null => {
  const saved = (booking.offer?.discountPaise ?? 0) + booking.gatewayDiscountPaise;
  if (booking.paidBy === "free" || saved === 0) return null;
  return fillTemplate(labels.saved, { offer: booking.offer?.label ?? "", amount: formatPaise(saved, locale) }).trim();
};

/** "Held, not charged", "Paid · Refunded ₹1,099.50", "Released"… */
const paymentLabel = (booking: AccountBooking, labels: AccountContent["account"]["bookings"]["payment"], locale: Locale): string | null => {
  if (booking.paidBy === "outside") return labels.outside;
  if (booking.paidBy === "free") return null;
  const payment = booking.payment;
  if (!payment || payment.status === "created") return null;
  if (payment.status === "failed") return labels.failed;
  if (payment.status === "authorized") return labels.held;
  if (payment.status === "refunded") {
    return ["declined", "cancelled", "expired"].includes(booking.status)
      ? labels.released
      : fillTemplate(labels.refunded, { amount: formatPaise(payment.refundedPaise, locale) });
  }
  return payment.refundedPaise > 0
    ? `${labels.charged} · ${fillTemplate(labels.refunded, { amount: formatPaise(payment.refundedPaise, locale) })}`
    : labels.charged;
};

/** What Siddhesh shared after the session: his note, and which files he emailed and when (the files are in the client's email). */
function SharedNotes({ notes, content, locale }: { notes: NonNullable<AccountBooking["notes"]>; content: AccountContent["account"]["bookings"]; locale: Locale }) {
  // One line per email: "Sent to your email on 5 Nov: chart.pdf, remedies.pdf".
  const emails = new Map<string, string[]>();
  for (const file of notes.files) emails.set(file.sentAt, [...(emails.get(file.sentAt) ?? []), file.name]);
  return (
    <div className="mt-3 rounded-2xl border border-accent-ink/25 bg-accent/[0.07] p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-accent-ink">
        <Sparkles className="size-4" aria-hidden />
        {content.notesTitle}
      </p>
      {notes.body ? <NoteView text={notes.body} className="mt-2" /> : null}
      {[...emails].map(([sentAt, names]) => (
        <p key={sentAt} className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
          <Paperclip className="mt-0.5 size-3.5 shrink-0 text-accent-ink" aria-hidden />
          {fillTemplate(content.filesEmailed, { date: formatDateTime(sentAt, locale, IST), names: names.join(", ") })}
        </p>
      ))}
    </div>
  );
}

/**
 * The account's bookings: upcoming first (soonest at the top), then past ones
 * (latest first). Each shows its status and payment, a link to its status
 * page, the Google Meet button once confirmed, and - while it can still be
 * cancelled - "Cancel booking", which first says exactly what goes back
 * under the refund policy (under 24 hours: nothing, so it offers the free
 * move on WhatsApp first).
 */
export function AccountBookings({ bookings, content, serviceNames, locale, now, token, onChange, formLabels, phoneLabels }: AccountBookingsProps) {
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ id: string; text: string; error: boolean } | null>(null);

  const upcoming = bookings
    .filter((booking) => Date.parse(booking.endsAt) >= now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = bookings.filter((booking) => Date.parse(booking.endsAt) < now);

  const cancel = async (booking: AccountBooking) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.cancelBooking(booking.id, token);
      onChange(merged(booking, result.booking));
      setNotice({ id: booking.id, text: content.cancelDone, error: false });
      setCancelling(null);
    } catch {
      setNotice({ id: booking.id, text: content.cancelError, error: true });
    } finally {
      setBusy(false);
    }
  };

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
        // A long list scrolls inside the card, so it doesn't stretch the page beside it.
        <ul className="mt-5 max-h-[min(36rem,75vh)] space-y-3 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          {[...upcoming, ...past].map((booking) => {
            const isUpcoming = upcoming.includes(booking);
            // Paid to Siddhesh directly, or made free by him: changed through him (WhatsApp). Their own free request (an offer) they can cancel.
            const terms = isUpcoming && (booking.paidBy === "online" || (booking.paidBy === "free" && booking.ownBooking))
              ? cancellationTerms({ status: booking.status, startsAt: booking.startsAt, amountPaise: booking.amountPaise, now, rules: bookingConfig })
              : null;
            const payment = paymentLabel(booking, content.payment, locale);
            const saved = savedLabel(booking, content.payment, locale);
            const open = cancelling === booking.id;
            // Under 24 hours: nothing back, so moving it (free, once) comes first.
            const late = booking.paidBy !== "free" && terms?.kind === "refund" && terms.amountPaise === 0;
            // What they shared can change until the session starts.
            const editable = (booking.status === "awaiting_approval" || booking.status === "confirmed") && Date.parse(booking.startsAt) > now;
            return (
              <li
                key={booking.id}
                className={cn("rounded-2xl border border-border p-4", isUpcoming ? "bg-bg" : "bg-bg/40 opacity-90")}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="flex min-w-0 flex-wrap items-center gap-2 font-semibold text-fg">
                    {booking.consultations ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold ring-1 ring-brand-gold/40">
                        <Layers className="size-3" aria-hidden />
                        {fillTemplate(content.combo, { count: booking.consultations })}
                      </span>
                    ) : null}
                    <span className="min-w-0">{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</span>
                  </p>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONES[booking.status])}>
                    {content.statuses[booking.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-fg">{formatDateTime(booking.startsAt, locale, IST)}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {fillTemplate(content.reference, { reference: booking.reference })} ·{" "}
                  {booking.paidBy === "free"
                    ? booking.offer
                      ? fillTemplate(content.payment.freeOffer, { offer: booking.offer.label })
                      : content.payment.free
                    : formatInr(booking.amountPaise / 100, locale)}
                  {payment ? ` · ${payment}` : ""}
                  {saved ? ` · ${saved}` : ""}
                </p>
                {booking.payBy && Date.parse(booking.payBy) > now ? (
                  <p className="mt-1 text-xs font-medium text-accent-ink">{fillTemplate(content.payBy, { deadline: formatDateTime(booking.payBy, locale, IST) })}</p>
                ) : null}
                {booking.status === "awaiting_approval" && booking.confirmBy ? (
                  <p className="mt-1 text-xs text-accent-ink">
                    {fillTemplate(content.confirmBy, { deadline: formatDateTime(booking.confirmBy, locale, IST) })}
                  </p>
                ) : null}

                {isUpcoming && (booking.status === "awaiting_approval" || booking.status === "confirmed") && !open ? (
                  <p className="mt-2 flex items-start gap-2 rounded-xl bg-subtle px-3 py-2 text-xs leading-relaxed text-muted">
                    <Info className="mt-px size-3.5 shrink-0 text-accent-ink" aria-hidden />
                    <span>
                      {content.changeTime}{" "}
                      <a
                        href={whatsappHref(fillTemplate(content.moveMessage, { reference: booking.reference }))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-accent-ink underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <MessageCircle className="size-3.5" aria-hidden />
                        {content.changeTimeLink}
                      </a>
                    </span>
                  </p>
                ) : null}

                {booking.notes ? <SharedNotes notes={booking.notes} content={content} locale={locale} /> : null}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {isUpcoming && booking.status === "confirmed" && booking.meetUrl ? (
                    <a
                      href={booking.meetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Video className="size-4" aria-hidden />
                      {joinWords(booking.meetUrl, { meet: content.join, on: content.joinOn, link: content.joinLink })}
                    </a>
                  ) : null}
                  {booking.payBy && Date.parse(booking.payBy) > now ? (
                    <LocalizedLink
                      href={`/book/status/?id=${booking.id}`}
                      locale={locale}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {content.pay}
                      <ChevronRight className="size-4" aria-hidden />
                    </LocalizedLink>
                  ) : null}
                  <LocalizedLink
                    href={`/book/status/?id=${booking.id}`}
                    locale={locale}
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-border px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {content.open}
                    <ChevronRight className="size-4" aria-hidden />
                  </LocalizedLink>
                  {editable && editing !== booking.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(booking.id);
                        setCancelling(null);
                        setNotice(null);
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <PenLine className="size-4 text-accent-ink" aria-hidden />
                      {content.edit.button}
                    </button>
                  ) : null}
                  {terms && !open ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelling(booking.id);
                        setEditing(null);
                        setNotice(null);
                      }}
                      className="inline-flex h-10 items-center rounded-full px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-600/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-rose-300"
                    >
                      {content.cancel}
                    </button>
                  ) : null}
                </div>

                {editable && editing === booking.id ? (
                  <EditBookingDetails
                    bookingId={booking.id}
                    content={content.edit}
                    formLabels={formLabels}
                    phoneLabels={phoneLabels}
                    locale={locale}
                    onClose={() => setEditing(null)}
                    onSubmit={async (body) => {
                      const updated = (await api.updateBookingDetails(booking.id, body, token)).booking;
                      setEditing(null);
                      onChange(merged(booking, updated));
                      setNotice({ id: booking.id, text: content.edit.saved, error: false });
                    }}
                  />
                ) : null}

                {terms && open ? (
                  <div role="group" aria-label={content.cancelTitle} className="mt-3 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
                    <p className="font-semibold text-fg">{content.cancelTitle}</p>
                    <p className="mt-1 text-sm text-fg">
                      {booking.paidBy === "free"
                        ? content.cancelFree
                        : terms.kind === "release"
                        ? fillTemplate(content.cancelRelease, { amount: formatPaise(terms.amountPaise, locale) })
                        : terms.amountPaise > 0
                          ? fillTemplate(content.cancelRefund, { amount: formatPaise(terms.amountPaise, locale), percent: terms.percent })
                          : content.cancelNoRefund}
                    </p>
                    {late ? <p className="mt-1 text-sm text-muted">{content.cancelLate}</p> : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {late ? (
                        <a
                          href={whatsappHref(fillTemplate(content.moveMessage, { reference: booking.reference }))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <MessageCircle className="size-4" aria-hidden />
                          {content.moveInstead}
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => cancel(booking)}
                        className={cn(
                          "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60",
                          late
                            ? "border border-rose-600/40 text-rose-700 hover:bg-rose-600/10 dark:text-rose-300"
                            : "bg-rose-700 text-white hover:bg-rose-800",
                        )}
                      >
                        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                        {busy ? content.cancelling : late ? content.cancelConfirmNoRefund : content.cancelConfirm}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setCancelling(null)}
                        className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {content.keep}
                      </button>
                    </div>
                  </div>
                ) : null}
                {notice?.id === booking.id ? (
                  <p role={notice.error ? "alert" : "status"} className={cn("mt-2 text-sm", notice.error ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300")}>
                    {notice.text}
                  </p>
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
