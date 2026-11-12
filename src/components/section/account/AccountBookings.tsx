"use client";

import { CalendarDays, CalendarPlus, ChevronRight, Crown, Info, Layers, Loader2, MessageCircle, Paperclip, PenLine, Sparkles, Video } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { NoteView } from "@/components/common/NoteView";
import { bookingConfig } from "@/config/booking.config";
import { api } from "@/lib/api/client";
import { whatsappHref } from "@/lib/booking";
import { joinWords } from "@/lib/booking-rules/meet";
import { cancellationTerms } from "@/lib/booking-rules/refunds";
import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AccountBooking, AccountContent, BookingStatus, Locale, PublicBooking, UiDictionary } from "@/types";
import { bookingBucket, bookingChargeText, isUpcomingBooking, nextUpcomingBooking, type BookingFilter } from "./bookings-view";
import { EditBookingDetails } from "./EditBookingDetails";

export { bookingBucket, bookingChargeText, isUpcomingBooking, nextUpcomingBooking, type BookingFilter };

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
export const STATUS_TONES: Record<BookingStatus, string> = {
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
  if (booking.paidBy === "free" || booking.paidBy === "subscription" || saved === 0) return null;
  return fillTemplate(labels.saved, { offer: booking.offer?.label ?? "", amount: formatPaise(saved, locale) }).trim();
};

/** "Held, not charged", "Paid · Refunded ₹1,099.50", "Released"… */
const paymentLabel = (booking: AccountBooking, labels: AccountContent["account"]["bookings"]["payment"], locale: Locale): string | null => {
  if (booking.paidBy === "outside") return labels.outside;
  if (booking.paidBy === "free" || booking.paidBy === "subscription") return null;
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
export function SharedNotes({
  notes,
  content,
  locale,
}: {
  notes: NonNullable<AccountBooking["notes"]>;
  content: AccountContent["account"]["bookings"];
  locale: Locale;
}) {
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
 * The account's bookings split cleanly into Upcoming (with a Next-session
 * spotlight), Completed & notes, Past & incomplete, and All, laid out in a
 * balanced 2-column grid on laptop so nothing stretches into a long column.
 */
export function AccountBookings({ bookings, content, serviceNames, locale, now, token, onChange, formLabels, phoneLabels }: AccountBookingsProps) {
  const counts = {
    upcoming: bookings.filter((booking) => bookingBucket(booking, now) === "upcoming").length,
    completed: bookings.filter((booking) => bookingBucket(booking, now) === "completed").length,
    past: bookings.filter((booking) => bookingBucket(booking, now) === "past").length,
    all: bookings.length,
  };

  const [filter, setFilter] = useState<BookingFilter>(() => (counts.upcoming > 0 ? "upcoming" : "all"));
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ id: string; text: string; error: boolean } | null>(null);

  const spotlight = nextUpcomingBooking(bookings, now);
  const showSpotlight = filter === "upcoming" && spotlight !== null;

  const filtered = bookings
    .filter((booking) => {
      if (filter === "all") return true;
      if (showSpotlight && spotlight && booking.id === spotlight.id) return false;
      return bookingBucket(booking, now) === filter;
    })
    .sort((a, b) => (filter === "upcoming" ? a.startsAt.localeCompare(b.startsAt) : b.startsAt.localeCompare(a.startsAt)));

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

  const filterTabs: { id: BookingFilter; label: string; count: number }[] = [
    { id: "upcoming", label: content.filters.upcoming, count: counts.upcoming },
    { id: "completed", label: content.filters.completed, count: counts.completed },
    { id: "past", label: content.filters.past, count: counts.past },
    { id: "all", label: content.filters.all, count: counts.all },
  ];

  // Keep cancel feedback visible even when cancelling moves the booking out of the active filter.
  const noticeInView = notice !== null && ((showSpotlight && spotlight?.id === notice.id) || filtered.some((item) => item.id === notice.id));

  return (
    <section aria-labelledby="account-bookings" className="space-y-5">
      <div className="flex flex-col gap-4 rounded-[2rem] border border-border bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="account-bookings" className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
            <CalendarDays className="size-5 text-accent-ink" aria-hidden />
            {content.title}
          </h2>
          {bookings.length > 0 ? (
            <ButtonLink href={content.emptyCta.href} locale={locale} variant="secondary" className="h-10 px-4">
              <CalendarPlus className="size-3.5" aria-hidden />
              {content.emptyCta.label}
            </ButtonLink>
          ) : null}
        </div>

        {bookings.length > 0 ? (
          <div role="tablist" aria-label={content.title} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {filterTabs.map((item) => {
              const selected = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    "inline-flex min-h-[42px] min-w-0 items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:rounded-full sm:px-3.5 sm:text-sm",
                    selected
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-bg text-muted hover:border-accent-ink/40 hover:text-fg",
                  )}
                >
                  <span className="leading-snug">{item.label}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums sm:text-xs",
                      selected ? "bg-on-primary/15 text-on-primary" : "bg-subtle text-muted",
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {notice && !noticeInView ? (
          <p
            role={notice.error ? "alert" : "status"}
            className={cn(
              "rounded-2xl border px-4 py-3 text-sm",
              notice.error ? "border-rose-600/30 bg-rose-600/10 text-rose-700 dark:text-rose-300" : "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300",
            )}
          >
            {notice.text}
          </p>
        ) : null}
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-[2rem] border border-border bg-surface px-5 py-10 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent-ink">
            <CalendarPlus className="size-6" aria-hidden />
          </span>
          <p className="mt-3 text-fg">{content.empty}</p>
          <ButtonLink href={content.emptyCta.href} locale={locale} className="mt-4">
            {content.emptyCta.label}
          </ButtonLink>
        </div>
      ) : (
        <div className="space-y-5">
          {showSpotlight && spotlight ? (
            <BookingCard
              booking={spotlight}
              content={content}
              serviceNames={serviceNames}
              locale={locale}
              now={now}
              token={token}
              onChange={onChange}
              formLabels={formLabels}
              phoneLabels={phoneLabels}
              editing={editing === spotlight.id}
              cancelling={cancelling === spotlight.id}
              busy={busy}
              notice={notice?.id === spotlight.id ? notice : null}
              onStartEdit={() => {
                setEditing(spotlight.id);
                setCancelling(null);
                setNotice(null);
              }}
              onStopEdit={(updated) => {
                setEditing(null);
                if (updated) {
                  onChange(updated);
                  setNotice({ id: spotlight.id, text: content.edit.saved, error: false });
                }
              }}
              onStartCancel={() => {
                setCancelling(spotlight.id);
                setEditing(null);
                setNotice(null);
              }}
              onStopCancel={() => setCancelling(null)}
              onConfirmCancel={() => void cancel(spotlight)}
              featured
            />
          ) : null}

          {filtered.length > 0 ? (
            <ul className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              {filtered.map((booking) => (
                <li key={booking.id}>
                  <BookingCard
                    booking={booking}
                    content={content}
                    serviceNames={serviceNames}
                    locale={locale}
                    now={now}
                    token={token}
                    onChange={onChange}
                    formLabels={formLabels}
                    phoneLabels={phoneLabels}
                    editing={editing === booking.id}
                    cancelling={cancelling === booking.id}
                    busy={busy}
                    notice={notice?.id === booking.id ? notice : null}
                    onStartEdit={() => {
                      setEditing(booking.id);
                      setCancelling(null);
                      setNotice(null);
                    }}
                    onStopEdit={(updated) => {
                      setEditing(null);
                      if (updated) {
                        onChange(updated);
                        setNotice({ id: booking.id, text: content.edit.saved, error: false });
                      }
                    }}
                    onStartCancel={() => {
                      setCancelling(booking.id);
                      setEditing(null);
                      setNotice(null);
                    }}
                    onStopCancel={() => setCancelling(null)}
                    onConfirmCancel={() => void cancel(booking)}
                  />
                </li>
              ))}
            </ul>
          ) : !showSpotlight ? (
            <div className="rounded-[2rem] border border-border bg-surface px-5 py-10 text-center">
              <p className="text-sm text-muted">{content.emptyFilter}</p>
            </div>
          ) : null}
        </div>
      )}

      <p className="flex items-start gap-2 rounded-2xl border border-border/70 bg-surface px-4 py-3 text-xs leading-relaxed text-muted">
        <Info className="mt-px size-3.5 shrink-0 text-accent-ink" aria-hidden />
        {content.guestNote}
      </p>
    </section>
  );
}

/** Single booking card (used in both the Next-session spotlight and the 2-column grid). */
function BookingCard({
  booking,
  content,
  serviceNames,
  locale,
  now,
  token,
  formLabels,
  phoneLabels,
  editing,
  cancelling,
  busy,
  notice,
  onStartEdit,
  onStopEdit,
  onStartCancel,
  onStopCancel,
  onConfirmCancel,
  featured = false,
}: {
  booking: AccountBooking;
  content: AccountContent["account"]["bookings"];
  serviceNames: Record<string, string>;
  locale: Locale;
  now: number;
  token: string;
  onChange: (booking: AccountBooking) => void;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
  editing: boolean;
  cancelling: boolean;
  busy: boolean;
  notice: { id: string; text: string; error: boolean } | null;
  onStartEdit: () => void;
  onStopEdit: (updated?: AccountBooking) => void;
  onStartCancel: () => void;
  onStopCancel: () => void;
  onConfirmCancel: () => void;
  featured?: boolean;
}) {
  const isUpcoming = isUpcomingBooking(booking, now);
  // Paid to Siddhesh directly, or made free by him: changed through him (WhatsApp). Their own free request (an offer) they can cancel.
  const terms =
    isUpcoming && (booking.paidBy === "online" || (booking.paidBy === "free" && booking.ownBooking))
      ? cancellationTerms({ status: booking.status, startsAt: booking.startsAt, amountPaise: booking.amountPaise, now, rules: bookingConfig })
      : null;
  const payment = paymentLabel(booking, content.payment, locale);
  const saved = savedLabel(booking, content.payment, locale);
  // Under 24 hours: nothing back, so moving it (free, once) comes first.
  const late = booking.paidBy !== "free" && terms?.kind === "refund" && terms.amountPaise === 0;
  // What they shared can change until the session starts.
  const editable = (booking.status === "awaiting_approval" || booking.status === "confirmed") && Date.parse(booking.startsAt) > now;

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-[1.75rem] border p-5 transition-colors",
        featured
          ? "border-accent-ink/40 bg-surface bg-[radial-gradient(75%_110%_at_100%_0%,rgb(var(--c-accent)/0.14),transparent_60%)]"
          : isUpcoming
            ? "border-border bg-surface"
            : "border-border/80 bg-surface/80",
      )}
    >
      {featured ? (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-ink">
          <Sparkles className="size-3.5" aria-hidden />
          {content.spotlight}
        </p>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className={cn("flex flex-wrap items-center gap-2 font-display font-semibold text-fg", featured ? "text-lg md:text-xl" : "text-base")}>
            {booking.consultations ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-indigo px-2 py-0.5 text-[11px] font-semibold text-brand-gold ring-1 ring-brand-gold/40">
                <Layers className="size-3" aria-hidden />
                {fillTemplate(content.combo, { count: booking.consultations })}
              </span>
            ) : null}
            <span className="min-w-0">{serviceNames[booking.serviceSlug] ?? booking.serviceSlug}</span>
          </p>
          <p className="mt-1 text-sm font-medium text-fg">{formatDateTime(booking.startsAt, locale, IST)}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_TONES[booking.status])}>
          {content.statuses[booking.status]}
        </span>
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
        <span>{fillTemplate(content.reference, { reference: booking.reference })}</span>
        <span aria-hidden>·</span>
        {booking.paidBy === "subscription" ? (
          <span className="inline-flex items-center gap-1 font-medium text-accent-ink">
            <Crown className="size-3" aria-hidden />
            {bookingChargeText(booking, content, locale)}
          </span>
        ) : (
          <span>{bookingChargeText(booking, content, locale)}</span>
        )}
        {payment ? (
          <>
            <span aria-hidden>·</span>
            <span>{payment}</span>
          </>
        ) : null}
        {saved ? (
          <>
            <span aria-hidden>·</span>
            <span>{saved}</span>
          </>
        ) : null}
      </p>

      {booking.payBy && Date.parse(booking.payBy) > now ? (
        <p className="mt-2 text-xs font-medium text-accent-ink">{fillTemplate(content.payBy, { deadline: formatDateTime(booking.payBy, locale, IST) })}</p>
      ) : null}
      {booking.status === "awaiting_approval" && booking.confirmBy ? (
        <p className="mt-2 text-xs text-accent-ink">
          {fillTemplate(content.confirmBy, { deadline: formatDateTime(booking.confirmBy, locale, IST) })}
        </p>
      ) : null}

      {isUpcoming && (booking.status === "awaiting_approval" || booking.status === "confirmed") && !cancelling ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-subtle/80 px-3 py-2 text-xs leading-relaxed text-muted">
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

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {isUpcoming && booking.status === "confirmed" && booking.meetUrl ? (
          <a
            href={booking.meetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto"
          >
            <Video className="size-4" aria-hidden />
            {joinWords(booking.meetUrl, { meet: content.join, on: content.joinOn, link: content.joinLink })}
          </a>
        ) : null}
        {booking.payBy && Date.parse(booking.payBy) > now ? (
          <LocalizedLink
            href={`/book/status/?id=${booking.id}`}
            locale={locale}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto"
          >
            {content.pay}
            <ChevronRight className="size-4" aria-hidden />
          </LocalizedLink>
        ) : null}
        <LocalizedLink
          href={`/book/status/?id=${booking.id}`}
          locale={locale}
          className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-bg px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {content.open}
          <ChevronRight className="size-4" aria-hidden />
        </LocalizedLink>
        {editable && !editing ? (
          <button
            type="button"
            onClick={onStartEdit}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-bg px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <PenLine className="size-4 text-accent-ink" aria-hidden />
            {content.edit.button}
          </button>
        ) : null}
        {terms && !cancelling ? (
          <button
            type="button"
            onClick={onStartCancel}
            className="inline-flex h-10 items-center rounded-full px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-600/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-rose-300"
          >
            {content.cancel}
          </button>
        ) : null}
      </div>

      {editable && editing ? (
        <EditBookingDetails
          bookingId={booking.id}
          content={content.edit}
          formLabels={formLabels}
          phoneLabels={phoneLabels}
          locale={locale}
          onClose={() => onStopEdit()}
          onSubmit={async (body) => {
            const updated = (await api.updateBookingDetails(booking.id, body, token)).booking;
            onStopEdit(merged(booking, updated));
          }}
        />
      ) : null}

      {terms && cancelling ? (
        <div role="group" aria-label={content.cancelTitle} className="mt-4 rounded-2xl border border-rose-600/25 bg-rose-600/[0.06] p-4">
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
              onClick={onConfirmCancel}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60",
                late ? "border border-rose-600/40 text-rose-700 hover:bg-rose-600/10 dark:text-rose-300" : "bg-rose-700 text-white hover:bg-rose-800",
              )}
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? content.cancelling : late ? content.cancelConfirmNoRefund : content.cancelConfirm}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onStopCancel}
              className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {content.keep}
            </button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p role={notice.error ? "alert" : "status"} className={cn("mt-3 text-sm", notice.error ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300")}>
          {notice.text}
        </p>
      ) : null}
    </article>
  );
}
