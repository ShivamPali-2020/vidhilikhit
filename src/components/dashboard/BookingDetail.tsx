"use client";

import { Crown, MessageSquareQuote, Pencil, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { EditBookingDetails } from "@/components/section/account/EditBookingDetails";
import { api } from "@/lib/api/client";
import { bookingRefunds } from "@/lib/dashboard/booking-refunds";
import { loadBooking } from "@/lib/dashboard/dashboard-data";
import { requestStanding } from "@/lib/dashboard/standing";
import { firstNameOf } from "@/lib/account/me";
import { fillTemplate, formatDateTime, formatPaise, formatWeekdayDateTime } from "@/lib/format";
import { gatewayName } from "@/lib/payments/names";
import { refundSums } from "@/lib/payments/refunds";
import type { BookingAsks, BookingHistoryEntry, DashboardBooking, DashboardRefund, RequestStanding, UiDictionary } from "@/types";
import { BookingActions, type ActionResult } from "./BookingActions";
import { BookingHistory } from "./BookingHistory";
import { CalendarFlagCard } from "./calendar/CalendarFlagCard";
import { DirectPaymentDetails } from "./DirectPaymentDetails";
import { MeetingCard } from "./MeetingCard";
import { OffersUsed } from "./offers/OffersUsed";
import { PaymentLinkCard } from "./PaymentLinkCard";
import { OwedRefundCard, RefundsList } from "./RefundsList";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { SessionNotes } from "./notes/SessionNotes";
import { TeamNotes } from "./notes/TeamNotes";
import { amountLabel, BookingFacts, ComboMark, ContactLinks, dotted, IST, Notice, StatusPill } from "./parts";
import { StandingChips } from "./RequestCard";
import { BackLink } from "./ui/controls";

type Loaded = {
  booking: DashboardBooking;
  history: BookingHistoryEntry[];
  refunds: DashboardRefund[];
  standing: RequestStanding;
  loadedAt: number;
};

type Load = { status: "waiting" } | { status: "loading" } | { status: "missing" } | { status: "error" } | ({ status: "ready" } & Loaded);

/** The payment's state in words (owners, who see the payment). */
const paymentStatus = (booking: DashboardBooking, labels: DashboardContent["booking"]["payment"]) => {
  if (booking.paidBy === "outside") return labels.outside;
  if (booking.paidBy === "free") return labels.free;
  if (booking.paidBy === "subscription") return labels.subscription;
  const payment = booking.payment;
  if (booking.status === "held" && booking.madeByTeam) return labels.link;
  if (!payment) return labels.created;
  const notGoingAhead = ["declined", "cancelled", "expired"].includes(booking.status);
  if (payment.status === "refunded") return notGoingAhead ? labels.released : labels.refunded;
  // Paid but never confirmed: the gateway gives it back by itself.
  if (payment.status === "authorized" && notGoingAhead) return labels.releasing;
  if (payment.status === "captured" && payment.refundedPaise > 0) return fillTemplate(labels.partlyRefunded, { amount: formatPaise(payment.refundedPaise, "en") });
  return labels[payment.status];
};

/** The payment's state in words for team members, from the booking alone (they see no payments or amounts); null when it says nothing useful. */
const teamPaymentStatus = (booking: DashboardBooking, labels: DashboardContent["booking"]["payment"]): string | null => {
  if (booking.paidBy === "outside") return labels.outsideTeam;
  if (booking.paidBy === "free") return labels.free;
  if (booking.paidBy === "subscription") return labels.subscription;
  switch (booking.status) {
    case "held":
      return booking.madeByTeam ? labels.link : labels.created;
    case "expired":
      return labels.created;
    case "awaiting_approval":
      return labels.authorized;
    case "confirmed":
    case "completed":
    case "no_show":
      return labels.captured;
    case "declined":
      return labels.released;
    case "refund_pending":
    case "refunded":
      return labels.refundedTeam;
    case "cancelled":
      return null;
  }
};

/**
 * WhatsApp to the client asking for a review, in their language, with the
 * review page's link already holding their name, consultation and booking
 * reference (so the review shows they booked).
 */
const reviewInvite = (booking: DashboardBooking, invite: DashboardContent["reviews"]["invite"]): string | null => {
  const digits = booking.contactPhone.replace(/\D/g, "");
  if (!digits) return null;
  const locale = booking.locale === "hi" || booking.locale === "mr" ? booking.locale : "en";
  const name = firstNameOf(booking.contactName);
  const link = `${window.location.origin}/${locale}/review/?${new URLSearchParams({ name, for: booking.serviceSlug, ref: booking.reference }).toString()}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(fillTemplate(invite[locale], { name, link }))}`;
};

/** A titled card on the booking page. */
function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * One booking (`/dashboard/booking/?id=…`, the link in the owner's emails):
 * when and what, how its time stands, the actions, what the client shared,
 * how to reach them, the payment and refunds, and its whole history.
 */
export function BookingDetail({
  serviceNames,
  serviceAsks,
  formLabels,
  phoneLabels,
}: {
  serviceNames: Record<string, string>;
  /** What each consultation's form asks for (the details editor shows those fields). */
  serviceAsks: Record<string, BookingAsks>;
  formLabels: UiDictionary["tools"]["form"];
  phoneLabels: UiDictionary["phone"];
}) {
  const { content, refreshRequests, isOwner, token } = useDashboard();
  const [editingDetails, setEditingDetails] = useState(false);
  const b = content.booking;
  const [id, setId] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ status: "waiting" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<ActionResult | null>(null);

  const readAddress = useEffectEvent(() => {
    const value = new URLSearchParams(window.location.search).get("id");
    setId(value);
    if (!value) setLoad({ status: "missing" });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadBooking(id).then(
      (found) => {
        if (!active) return;
        if (!found) {
          setLoad({ status: "missing" });
          return;
        }
        setLoad({
          status: "ready",
          booking: found.booking,
          history: found.history,
          refunds: found.refunds,
          standing: requestStanding(found.booking, found.requests, found.confirmed),
          loadedAt: Date.now(),
        });
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const reload = () => setAttempt((count) => count + 1);
  const acted = (result: ActionResult) => {
    setNotice(result);
    reload();
    refreshRequests();
  };

  const back = <BackLink href="/dashboard/bookings/" label={b.back} />;

  if (load.status === "waiting" || load.status === "loading") {
    return (
      <div className="space-y-4">
        {back}
        <p role="status" className="py-16 text-center text-muted">
          {b.loading}
        </p>
      </div>
    );
  }
  if (load.status === "missing" || load.status === "error") {
    return (
      <div className="space-y-4">
        {back}
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{load.status === "missing" ? b.notFound : content.gate.error}</p>
          {load.status === "error" ? (
            <Button variant="secondary" className="mt-4" onClick={reload}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  const { booking, history, refunds, standing, loadedAt } = load;
  // When the client (or the team) last changed what they shared (shown over it).
  const lastChange = history.findLast((entry) => entry.kind === "details_changed" || entry.kind === "details_changed_by_team") ?? null;
  const isRequest = booking.status === "awaiting_approval";
  const amount = amountLabel(booking, b.payment.free);
  // An offer (ours or the gateway's) took some off: the price before it shows, and what was paid.
  const offered = Boolean(booking.price?.offerDiscountPaise || booking.price?.gatewayDiscountPaise);
  // Owners: what was paid and refunded, and a refund still to send by hand (the gateway refused it).
  const money = isOwner ? bookingRefunds(booking, refunds) : null;
  const status = isOwner
    ? dotted(
        paymentStatus(booking, b.payment),
        booking.paidBy === "outside" && money && money.sums.givenPaise > 0 ? fillTemplate(content.refunds.already, { amount: formatPaise(money.sums.givenPaise, "en") }) : null,
      )
    : teamPaymentStatus(booking, b.payment);
  // An unpaid booking whose last attempt failed (owners see why).
  const lastFailure = (booking.status === "held" || booking.status === "expired") && booking.payment?.status === "failed" ? booking.payment : null;
  const language = b.languages[booking.locale as keyof typeof b.languages] ?? booking.locale;

  return (
    <div className="space-y-5">
      {back}

      <section className="rounded-3xl border border-border/85 bg-surface p-5 shadow-[0_1px_2px_rgb(var(--c-fg)/0.04)] sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words font-display text-2xl font-semibold text-fg sm:text-3xl">{booking.contactName}</h1>
              <StatusPill status={booking.status} labels={b.statuses} />
              {booking.combo ? <ComboMark label={fillTemplate(content.common.comboMark, { count: booking.combo.consultations })} /> : null}
              {booking.plan ? (
                <Link href={`/dashboard/subscription/?id=${booking.plan.subscriptionId}`} className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-gold to-accent px-2.5 py-0.5 text-xs font-semibold text-brand-indigo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  <Crown className="size-3.5" aria-hidden />
                  {booking.plan.label || b.payment.subscription}
                </Link>
              ) : null}
              {booking.plan?.cancelled ? <span className="rounded-full bg-rose-600/10 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-400/15 dark:text-rose-300">{b.planCancelled}</span> : null}
              {booking.madeByTeam ? <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold text-muted">{b.madeByTeam}</span> : null}
            </div>
            <p className="text-sm text-muted">
              {dotted(serviceNames[booking.serviceSlug] ?? booking.serviceSlug, amountLabel(booking, b.payment.free), booking.reference)}
            </p>
          </div>
          <p className="shrink-0 rounded-2xl bg-subtle/80 px-4 py-2 font-display text-base font-semibold text-fg sm:text-right sm:text-lg">
            {formatWeekdayDateTime(booking.startsAt, "en", IST)}
          </p>
        </div>
        {isRequest ? (
          <div className="mt-2">
            <StandingChips booking={booking} standing={standing} labels={b} />
            {standing.takenBy ? <p className="mt-2 text-sm text-muted">{fillTemplate(b.takenText, { name: standing.takenBy.contactName })}</p> : null}
          </div>
        ) : null}
        {notice ? (
          <div className="mt-4">
            <Notice text={notice.text} error={notice.error} />
          </div>
        ) : null}
        {money?.owed ? (
          <div className="mt-5">
            <OwedRefundCard owed={money.owed} bookingId={booking.id} paidPaise={money.paidPaise} sums={money.sums} payment={booking.payment} onDone={acted} />
          </div>
        ) : null}
        {booking.status === "held" && booking.madeByTeam ? (
          <div className="mt-5">
            <PaymentLinkCard booking={booking} onDone={acted} />
          </div>
        ) : null}
        {booking.status === "expired" && booking.madeByTeam ? <p className="mt-4 text-sm text-muted">{b.paymentLink.expired}</p> : null}
        {booking.status === "confirmed" && booking.calendarFlag && Date.parse(booking.endsAt) > loadedAt ? (
          <div className="mt-5">
            <CalendarFlagCard booking={booking} onDone={acted} />
          </div>
        ) : null}
        {booking.status === "confirmed" && Date.parse(booking.endsAt) > loadedAt ? (
          <div className="mt-5">
            <MeetingCard key={booking.meetUrl ?? "none"} booking={booking} onDone={acted} />
          </div>
        ) : null}
        <div className="mt-5 empty:hidden">
          <BookingActions booking={booking} takenBy={standing.takenBy} refunds={refunds} onDone={acted} now={loadedAt} />
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card
            title={b.details.title}
            action={
              editingDetails ? null : (
                <button
                  type="button"
                  onClick={() => setEditingDetails(true)}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Pencil className="size-4 shrink-0" aria-hidden />
                  {b.details.change}
                </button>
              )
            }
          >
            {lastChange ? (
              <p className="mb-3 inline-flex rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
                {fillTemplate(lastChange.kind === "details_changed" ? b.details.updated : b.details.updatedByTeam, { time: formatDateTime(lastChange.createdAt, "en", IST) })}
              </p>
            ) : null}
            {editingDetails ? (
              <EditBookingDetails
                bookingId={booking.id}
                content={b.details.editor}
                formLabels={formLabels}
                phoneLabels={phoneLabels}
                locale="en"
                team={{ asks: serviceAsks[booking.serviceSlug] ?? "question" }}
                onClose={() => setEditingDetails(false)}
                onSubmit={async ({ details }) => {
                  await api.updateDetailsByTeam(booking.id, { details }, token);
                  setEditingDetails(false);
                  acted({ text: b.details.saved, error: false });
                }}
              />
            ) : (
              <BookingFacts booking={booking} labels={b.details} />
            )}
          </Card>
          {booking.status === "confirmed" || booking.status === "completed" ? <SessionNotes booking={booking} /> : null}
          <Card title={content.booking.history.title}>
            <BookingHistory createdAt={booking.createdAt} madeByTeam={booking.madeByTeam} history={history} labels={b.history} />
          </Card>
        </div>

        <div className="space-y-5 xl:sticky xl:top-8 xl:self-start">
          <Card title={b.contact.title}>
            <Link href={`/dashboard/client/?email=${encodeURIComponent(booking.contactEmail)}`} className="font-semibold text-fg underline-offset-4 hover:text-accent-ink hover:underline">
              {booking.contactName}
            </Link>
            <p className="mt-1 text-sm text-fg [overflow-wrap:anywhere]">{booking.contactPhone}</p>
            <p className="text-sm text-fg [overflow-wrap:anywhere]">{booking.contactEmail}</p>
            <p className="mt-1 text-xs text-muted">{fillTemplate(b.language, { language })}</p>
            <div className="mt-4">
              <ContactLinks booking={booking} labels={b.contact} />
            </div>
            {booking.status === "completed" && reviewInvite(booking, content.reviews.invite) ? (
              <a
                href={reviewInvite(booking, content.reviews.invite) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-accent/15 px-4 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <MessageSquareQuote className="size-4" aria-hidden />
                {content.reviews.invite.button}
              </a>
            ) : null}
          </Card>
          <Card title={b.payment.title}>
            <dl className="space-y-1.5 text-sm">
              {/* What offers took off: the names for everyone, the amounts for owners. */}
              {offered && booking.price?.listPaise != null ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{b.payment.price}</dt>
                  <dd className="text-muted line-through">{formatPaise(booking.price.listPaise, "en")}</dd>
                </div>
              ) : null}
              {booking.offerLabel ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{b.payment.offer}</dt>
                  <dd className="text-right text-emerald-800 dark:text-emerald-300">
                    {booking.offerLabel}
                    {booking.price?.offerDiscountPaise ? ` · −${formatPaise(booking.price.offerDiscountPaise, "en")}` : ""}
                  </dd>
                </div>
              ) : null}
              {booking.gatewayOffer || booking.price?.gatewayDiscountPaise ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{b.payment.gatewayOffer}</dt>
                  <dd className="text-right text-emerald-800 [overflow-wrap:anywhere] dark:text-emerald-300">
                    {booking.gatewayOffer ?? b.payment.gatewayOfferUnnamed}
                    {booking.price?.gatewayDiscountPaise ? ` · −${formatPaise(booking.price.gatewayDiscountPaise, "en")}` : ""}
                  </dd>
                </div>
              ) : null}
              {amount ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{offered ? b.payment.paid : b.payment.amount}</dt>
                  <dd className="font-semibold text-fg">{amount}</dd>
                </div>
              ) : null}
              {status ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{b.payment.status}</dt>
                  <dd className="text-right text-fg">{status}</dd>
                </div>
              ) : null}
              {booking.payment?.method ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{b.payment.method}</dt>
                  <dd className="text-fg">{booking.payment.method}</dd>
                </div>
              ) : null}
              {booking.payment?.providerPaymentId ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{fillTemplate(b.payment.gatewayPayment, { gateway: gatewayName(booking.payment.provider) })}</dt>
                  <dd className="font-mono text-xs text-fg [overflow-wrap:anywhere]">{booking.payment.providerPaymentId}</dd>
                </div>
              ) : null}
            </dl>
            {isOwner && booking.paidBy === "outside" && booking.directPayment ? (
              <DirectPaymentDetails
                key={`${booking.id}-${loadedAt}`}
                saved={booking.directPayment}
                onSave={async ({ method, reference }) => {
                  await api.updateDirectPayment(booking.id, { method, ...(reference ? { reference } : {}) }, token);
                }}
                onSaved={reload}
              />
            ) : null}
            {isOwner ? <OffersUsed booking={booking} labels={b.payment.used} /> : null}
            {lastFailure ? (
              <p className="mt-3 rounded-2xl bg-rose-600/10 px-3 py-2 text-sm text-rose-800 dark:text-rose-200">
                {lastFailure.failureReason ? fillTemplate(b.payment.lastFailed, { reason: lastFailure.failureReason }) : b.payment.lastFailedPlain}
                {lastFailure.failedAt ? <span className="block text-xs opacity-80">{formatDateTime(lastFailure.failedAt, "en", IST)}</span> : null}
              </p>
            ) : null}
            {refunds.length > 0 ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-fg">{b.payment.refunds}</h3>
                <RefundsList
                  refunds={refunds}
                  paidPaise={money?.paidPaise ?? booking.amountPaise ?? 0}
                  sums={money?.sums ?? refundSums(booking.amountPaise ?? 0, refunds)}
                  target={{ kind: "booking", id: booking.id }}
                  labels={b.payment}
                  onDone={acted}
                />
              </>
            ) : null}
            {isOwner ? null : <p className="mt-3 text-xs text-muted">{b.payment.teamNote}</p>}
          </Card>
          <TeamNotes clientEmail={booking.contactEmail} booking={{ id: booking.id, reference: booking.reference }} />
        </div>
      </div>
    </div>
  );
}
