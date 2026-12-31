"use client";

import {
  CalendarPlus,
  CheckCircle2,
  CircleSlash,
  CreditCard,
  Hourglass,
  Layers,
  Loader2,
  MessageCircle,
  RotateCcw,
  RotateCw,
  Sparkles,
  UserRound,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { isFeatureOn } from "@/config/features.config";
import { siteConfig } from "@/config/site.config";
import { ApiError, api } from "@/lib/api/client";
import { whatsappHref } from "@/lib/booking";
import { joinWords } from "@/lib/booking-rules/meet";
import { openCheckout } from "@/lib/payments/checkout";
import { fillTemplate, formatFullDateTime, formatPaise, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { BookingStatus, Locale, PublicBooking } from "@/types";
import type { BookingContent } from "./booking.schema";
import { PaymentCheck } from "./PaymentCheck";

type BookingStatusViewProps = {
  content: BookingContent;
  serviceNames: Record<string, string>;
  locale: Locale;
};

type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; booking: PublicBooking };

const IST = "Asia/Kolkata";
/** Statuses that change by themselves soon (payment arriving, Siddhesh confirming): the page checks again. */
const WAITING: readonly BookingStatus[] = ["held", "awaiting_approval", "refund_pending"];
const POLL_MS = 6000;

const ICONS: Record<BookingStatus, LucideIcon> = {
  held: Loader2,
  awaiting_approval: Hourglass,
  confirmed: CheckCircle2,
  completed: Sparkles,
  no_show: CircleSlash,
  declined: CircleSlash,
  cancelled: CircleSlash,
  refund_pending: RotateCcw,
  refunded: RotateCcw,
  expired: CircleSlash,
};

/** "20261103T043000Z": Google Calendar's date format. */
const calendarStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** What offers saved: ours ("Diwali offer · DIWALI saved you ₹500") and one at the payment gateway. */
const savedLines = (booking: PublicBooking, labels: BookingContent["status"]["payment"], locale: Locale): string[] => [
  ...(booking.offer ? [fillTemplate(labels.offer, { offer: booking.offer.label, amount: formatPaise(booking.offer.discountPaise, locale) })] : []),
  ...(booking.gatewayOffer ? [fillTemplate(labels.gatewayOffer, { amount: formatPaise(booking.gatewayOffer.discountPaise, locale) })] : []),
];

/** The payment line, with what offers saved: held, charged (a refund on its way), refunded or returned; paid to Siddhesh directly; free (with its offer). */
const paymentLine = (booking: PublicBooking, labels: BookingContent["status"]["payment"], locale: Locale): string => {
  if (booking.paidBy === "free") return booking.offer ? fillTemplate(labels.freeOffer, { offer: booking.offer.label }) : labels.free;
  const line = moneyLine(booking, labels, locale);
  return booking.payment?.status === "failed" ? line : [line, ...savedLines(booking, labels, locale)].join(" · ");
};

const moneyLine = (booking: PublicBooking, labels: BookingContent["status"]["payment"], locale: Locale): string => {
  const amount = formatPaise(booking.amountPaise, locale);
  // Paid to Siddhesh directly: what he sent back by hand, too.
  if (booking.paidBy === "outside") {
    return [`${labels.outside}: ${amount}`, ...(booking.directRefundedPaise > 0 ? [fillTemplate(labels.refunded, { amount: formatPaise(booking.directRefundedPaise, locale) })] : [])].join(" · ");
  }
  const payment = booking.payment;
  if (!payment || payment.status === "created") return labels.pending;
  if (payment.status === "failed") return payment.failureReason ? `${labels.failed}: ${payment.failureReason}` : labels.failed;
  if (payment.status === "authorized") return fillTemplate(labels.held, { amount });
  if (payment.status === "refunded" && ["declined", "cancelled", "expired"].includes(booking.status)) {
    return fillTemplate(labels.released, { amount });
  }
  if (payment.status === "refunded") return fillTemplate(labels.refunded, { amount: formatPaise(payment.refundedPaise, locale) });
  return [
    fillTemplate(labels.charged, { amount }),
    ...(payment.refundedPaise > 0 ? [fillTemplate(labels.refunded, { amount: formatPaise(payment.refundedPaise, locale) })] : []),
    ...(payment.refundingPaise > 0 ? [fillTemplate(labels.refunding, { amount: formatPaise(payment.refundingPaise, locale) })] : []),
  ].join(" · ");
};

/**
 * A booking's status, read with its id from the address: a big status card
 * (it updates by itself while waiting for Siddhesh), the details, a
 * three-step timeline, and what to do next - join Meet, add it to a
 * calendar, manage it in the account, or message Siddhesh. While a payment
 * is on its way (the client's own booking, or a payment link just paid or
 * failed), "Checking your payment" takes the card's place for up to 3
 * minutes and says how it ended.
 */
export function BookingStatusView({ content, serviceNames, locale }: BookingStatusViewProps) {
  const s = content.status;
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [visitorZone, setVisitorZone] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [payProblem, setPayProblem] = useState(false);
  /** The payment window was opened on this page before: the backend checks the order still takes payments. */
  const windowOpened = useRef(false);
  /** A payment link was just paid, or an attempt failed: checking how it ended. */
  const [checking, setChecking] = useState(false);

  const readAddress = useEffectEvent(() => {
    setId(new URLSearchParams(window.location.search).get("id"));
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && zone !== IST && zone !== "Asia/Calcutta") setVisitorZone(zone);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    let timer: number | undefined;
    api.booking(id).then(
      ({ booking }) => {
        if (!active) return;
        setLoad({ status: "ready", booking });
        // The client's own unfinished payment is followed by the payment check instead.
        if (WAITING.includes(booking.status) && !(booking.status === "held" && !booking.payLink)) {
          timer = window.setTimeout(() => setAttempt((count) => count + 1), POLL_MS);
        }
      },
      (error: unknown) => active && setLoad({ status: error instanceof ApiError && error.status === 404 ? "missing" : "error" }),
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, attempt]);

  if (id === null || load.status === "missing") {
    return (
      <div className="rounded-[2rem] border border-border bg-surface p-8 text-center">
        <p className="text-fg">{s.notFound}</p>
        <ButtonLink href="/account/" locale={locale} variant="secondary" className="mt-5">
          <UserRound className="size-4" aria-hidden />
          {s.account}
        </ButtonLink>
      </div>
    );
  }
  if (load.status === "loading") {
    return (
      <p role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
        <Loader2 className="size-5 animate-spin text-accent-ink" aria-hidden />
        {s.loading}
      </p>
    );
  }
  if (load.status === "error") {
    return (
      <div role="alert" className="rounded-[2rem] border border-border bg-surface p-8 text-center">
        <p className="text-fg">{s.error}</p>
        <Button variant="secondary" onClick={() => setAttempt((count) => count + 1)} className="mt-5">
          <RotateCw className="size-4" aria-hidden />
          {s.retry}
        </Button>
      </div>
    );
  }

  const { booking } = load;
  const Icon = booking.payLink ? CreditCard : ICONS[booking.status];
  const service = serviceNames[booking.serviceSlug] ?? booking.serviceSlug;
  const good = booking.status === "confirmed" || booking.status === "completed";
  const closed = ["declined", "cancelled", "expired", "refund_pending", "refunded", "no_show"].includes(booking.status);
  const paid = booking.status !== "held" && booking.status !== "expired";
  const steps = [
    { label: s.timeline.paid, done: paid },
    { label: s.timeline.confirm, done: good },
    { label: s.timeline.session, done: booking.status === "completed" },
  ];
  const amount = formatPaise(booking.amountPaise, locale);
  // Cancelled with nothing to give back online: paid to Siddhesh directly, free, or a link never paid.
  // Charged and nothing coming back: cancelled late. Charged with a refund on its way: a request
  // that didn't go ahead, with a gateway that charges at once.
  const cancelledText =
    booking.paidBy === "outside"
      ? s.cancelledOutside
      : booking.paidBy === "free" || !booking.payment || booking.payment.status === "created"
        ? s.cancelledUnpaid
        : booking.payment.status === "captured" && booking.payment.refundingPaise === 0
          ? s.cancelledLate
          : s.texts.cancelled;

  /**
   * A payment link: the payment window for the booking's order. Paid, or an
   * attempt failed: the payment check says how it ended. A problem opening
   * the window says so (nothing was paid).
   */
  const pay = async () => {
    setPaying(true);
    setPayProblem(false);
    setChecking(false);
    let outcome;
    try {
      const checkout = await api.bookingCheckout(booking.id, windowOpened.current);
      windowOpened.current = true;
      outcome = await openCheckout({
        session: checkout.checkout,
        amountPaise: checkout.amountPaise,
        name: siteConfig.name,
        description: fillTemplate(s.payLink.checkout, { service, date: formatFullDateTime(booking.startsAt, locale, IST) }),
        prefill: { name: checkout.contact.name, email: checkout.contact.email, contact: checkout.contact.phone },
        timeoutSeconds: (Date.parse(checkout.holdExpiresAt) - Date.now()) / 1000,
        report: { bookingId: booking.id },
      });
    } catch (error) {
      // A payment already on its way (or gone through): check on it rather than ask for another.
      if (error instanceof ApiError && (error.code === "payment_in_progress" || error.code === "not_payable")) setChecking(true);
      else setPayProblem(true);
      setPaying(false);
      return;
    }
    if (outcome.kind === "paid") {
      // If this call fails, the check asks the gateway itself.
      await api.verifyPayment({ bookingId: booking.id, result: outcome.result }).catch(() => undefined);
      setChecking(true);
    } else if (outcome.failure !== null) {
      setChecking(true);
    }
    setPaying(false);
  };

  /** Paid: a moment to see it went through, then the booking as it is now. */
  const paidNow = () => {
    window.setTimeout(() => {
      setChecking(false);
      setAttempt((count) => count + 1);
    }, 1200);
  };
  const helpHref = whatsappHref(fillTemplate(s.whatsappMessage, { reference: booking.reference }));
  const showCheck = checking || (booking.status === "held" && !booking.payLink);

  const calendarHref = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: service,
    dates: `${calendarStamp(booking.startsAt)}/${calendarStamp(booking.endsAt)}`,
    details: booking.meetUrl ?? "",
  })}`;

  return (
    <div className="space-y-5">
      {showCheck ? (
        <PaymentCheck
          bookingId={booking.id}
          labels={content.pay.check}
          onPaid={paidNow}
          onRetry={booking.payLink ? pay : undefined}
          retryHref={`/book/${booking.serviceSlug}/`}
          retryLabel={s.bookAgain}
          helpHref={helpHref}
          locale={locale}
        />
      ) : (
        <div
          role="status"
          aria-live="polite"
          className="relative isolate overflow-hidden rounded-[2rem] bg-brand-indigo px-6 py-8 text-center text-brand-ivory md:px-10 md:py-10"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(var(--c-accent)/0.35),transparent_70%)]"
          />
          <p className="text-xs font-semibold text-brand-gold [:lang(en)_&]:uppercase [:lang(en)_&]:tracking-[0.18em]">{s.eyebrow}</p>
          <span
            aria-hidden
            className={cn(
              "mx-auto mt-4 grid size-16 place-items-center rounded-full ring-1",
              good ? "bg-emerald-400/15 text-emerald-300 ring-emerald-300/40" : closed ? "bg-brand-ivory/10 text-brand-lavender ring-brand-ivory/20" : "bg-brand-gold/15 text-brand-gold ring-brand-gold/40",
            )}
          >
            <Icon className={cn("size-8", booking.status === "held" && !booking.payLink && "animate-spin")} />
          </span>
          <h1 className="mt-4 font-display text-3xl font-semibold md:text-4xl">{booking.payLink ? s.payLink.title : s.titles[booking.status]}</h1>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-brand-lavender">
            {booking.payLink ? fillTemplate(s.payLink.text, { amount }) : booking.status === "cancelled" ? cancelledText : s.texts[booking.status]}
          </p>
          {booking.payLink && booking.holdExpiresAt ? (
            <div className="mt-6 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={pay}
                disabled={paying}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-gold px-7 font-semibold text-brand-indigo transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory disabled:opacity-70"
              >
                {paying ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <CreditCard className="size-5" aria-hidden />}
                {paying ? s.payLink.paying : fillTemplate(s.payLink.button, { amount })}
              </button>
              <p className="text-sm text-brand-ivory">{fillTemplate(s.payLink.deadline, { deadline: formatFullDateTime(booking.holdExpiresAt, locale, IST) })}</p>
              {payProblem ? (
                <p role="alert" className="text-sm text-brand-gold">
                  {s.payLink.failed}
                </p>
              ) : null}
            </div>
          ) : null}
          {booking.status === "awaiting_approval" && booking.confirmBy ? (
            <p className="mx-auto mt-4 inline-flex rounded-full bg-brand-ivory/10 px-4 py-1.5 text-sm font-medium text-brand-ivory ring-1 ring-brand-ivory/15">
              {fillTemplate(s.confirmBy, { deadline: formatFullDateTime(booking.confirmBy, locale, IST) })}
            </p>
          ) : null}
          {booking.status === "confirmed" && booking.meetUrl ? (
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={booking.meetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-gold px-6 font-semibold text-brand-indigo transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ivory"
              >
                <Video className="size-5" aria-hidden />
                {joinWords(booking.meetUrl, { meet: s.join, on: s.joinOn, link: s.joinLink })}
              </a>
              <a
                href={calendarHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-brand-ivory/30 px-6 font-medium text-brand-ivory transition-colors hover:border-brand-ivory/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              >
                <CalendarPlus className="size-5" aria-hidden />
                {s.addToCalendar}
              </a>
            </div>
          ) : null}
        </div>
      )}

      <div className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
        {booking.consultations ? (
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-brand-indigo px-3 py-1 text-xs font-semibold text-brand-gold ring-1 ring-brand-gold/40">
            <Layers className="size-3.5" aria-hidden />
            {fillTemplate(s.combo, { count: booking.consultations })}
          </p>
        ) : null}
        <p className="font-display text-xl font-semibold text-fg">{service}</p>
        <p className="mt-1 text-fg">{formatFullDateTime(booking.startsAt, locale, IST)}</p>
        <p className="text-xs text-muted">{content.time.zone}</p>
        {visitorZone ? (
          <p className="text-sm text-muted">{fillTemplate(s.localTime, { time: formatTime(booking.startsAt, locale, visitorZone) })}</p>
        ) : null}
        <p className="mt-3 text-sm text-muted">{fillTemplate(s.reference, { reference: booking.reference })}</p>
        <p className="mt-1 text-sm font-medium text-fg">{paymentLine(booking, s.payment, locale)}</p>

        {!closed ? (
          <ol className="mt-6 grid grid-cols-3 gap-2">
            {steps.map((step, index) => (
              <li key={step.label} className="text-center">
                <div className="flex items-center">
                  <span className={cn("h-0.5 flex-1", index === 0 ? "bg-transparent" : steps[index - 1]?.done ? "bg-emerald-500" : "bg-border")} />
                  <span
                    className={cn(
                      "grid size-8 place-items-center rounded-full text-xs font-semibold",
                      step.done ? "bg-emerald-600 text-white" : "bg-subtle text-muted ring-1 ring-border",
                    )}
                  >
                    {step.done ? <CheckCircle2 className="size-4" aria-hidden /> : index + 1}
                  </span>
                  <span className={cn("h-0.5 flex-1", index === steps.length - 1 ? "bg-transparent" : step.done ? "bg-emerald-500" : "bg-border")} />
                </div>
                <p className={cn("mt-2 text-xs", step.done ? "font-medium text-fg" : "text-muted")}>{step.label}</p>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="mt-7 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:flex-wrap">
          {closed ? (
            <ButtonLink href={isFeatureOn("booking") ? `/book/${booking.serviceSlug}/` : `/services/${booking.serviceSlug}/`} locale={locale}>
              {s.bookAgain}
            </ButtonLink>
          ) : null}
          <ButtonLink href="/account/" locale={locale} variant="secondary">
            <UserRound className="size-4" aria-hidden />
            {s.account}
          </ButtonLink>
          <a
            href={helpHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-medium text-fg transition-colors hover:border-brand-whatsapp hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <MessageCircle className="size-4 text-brand-whatsapp" aria-hidden />
            {s.whatsapp}
          </a>
        </div>
      </div>
    </div>
  );
}
