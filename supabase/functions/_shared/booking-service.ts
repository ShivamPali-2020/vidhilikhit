import { bookingConfig, sessionEmails, sessionLength } from "../../../src/config/booking.config.ts";
import { settingsFromRow, withSettings, type AvailabilityRow } from "../../../src/lib/booking-rules/availability.ts";
import { cancellationTerms, confirmDeadline, type CancellationTerms } from "../../../src/lib/booking-rules/refunds.ts";
import { bookingWindow, isOpenSlot, openSlots, type BusyInterval } from "../../../src/lib/booking-rules/slots.ts";
import type {
  AddClientRequest,
  PaymentProblemRequest,
  AssignSubscriptionRequest,
  AvailabilityDay,
  GiveCreditsRequest,
  BookingCheckoutResponse,
  BookingDetailsInput,
  CreateOrderRequest,
  CreateOrderResponse,
  CreateOwnerBookingRequest,
  DirectPaymentRequest,
  CreateOwnerBookingResponse,
  CreditAvailabilityResponse,
  CreditBookingRequest,
  CreditLinkCheckoutResponse,
  CreditLinkResponse,
  FreeRequestResponse,
  GiveCreditsResponse,
  PaymentCheckResponse,
  PaymentGatewaysResponse,
  PaymentHealth,
  PaymentsHealthResponse,
  PlanOrderRequest,
  PlanOrderResponse,
  PlanOrderStatusResponse,
  PublicBooking,
  PublicPlan,
  NotOwedRequest,
  QuoteRequest,
  QuoteResponse,
  RefundByHandEdit,
  RefundByHandRequest,
  RefundRequest,
  SentFile,
  SweepResponse,
  UpdateClientRequest,
} from "../../../src/types/api.ts";
import type { BookingRules } from "../../../src/types/booking.ts";
import type { CalendarFlag, CalendarFlagAction, CalendarGoogleResponse, CalendarSettings, CalendarSettingsRequest, GoogleBlock } from "../../../src/types/calendar.ts";
import type { BookedOffer, GatewayOfferDetails } from "../../../src/types/offers.ts";
import type { BookingPaidBy, BookingStatus, DirectPaymentMethod, PaymentStatus, RefundState, RefundVia, SentFileRow } from "../../../src/types/database.ts";
import { cleanReference } from "../../../src/lib/payments/direct.ts";
import { cleanRefundDay, maxEditPaise, owedAfterEdit, owedAfterRefusal, owedPartOf, REFUND_MIN_PAISE, refundSums, type RefundSums } from "../../../src/lib/payments/refunds.ts";
import type { ComboFormItem, ServiceConfig } from "../../../src/types/service.ts";
import { checkAnswers, questionsOf, snapshotOf, type ComboSnapshot } from "../../../src/lib/combos/combo.ts";
import { creditWindowEnd, lineBalance, pickCredit, type CreditSource } from "../../../src/lib/subscriptions/credits.ts";
import { cleanPlanLines, cleanPlanWords, cleanSnapshot, cleanValidity, istDate, istMidnight, PLAN_LIMITS, planEndsAt, planWordsIn, planWorth } from "../../../src/lib/subscriptions/plans.ts";
import type { LineBalance, PlanSnapshot, PlanWords } from "../../../src/types/subscription.ts";
import { createContent } from "./content.ts";
import {
  bookingCancelledEmail,
  bookingConfirmedEmail,
  bookingDeclinedEmail,
  bookingLocale,
  bookingMovedEmail,
  bookingReceivedEmail,
  clientAddedEmail,
  creditsEmail,
  creditsLinkEmail,
  meetChangedEmail,
  meetLinkEmail,
  ownerCancelledEmail,
  ownerCreditsPaidEmail,
  ownerPaymentTroubleEmail,
  ownerRefundByHandEmail,
  paymentTroubleEmail,
  planRefundSentEmail,
  refundSentEmail,
  type OwedReason,
  type PaymentTrouble,
  type SentRefund,
  ownerDetailsChangedEmail,
  ownerPaidEmail,
  paymentLinkEmail,
  refundIssuedEmail,
  reviewRequestEmail,
  sessionNotesEmail,
  sessionReminderEmail,
  ownerNewBookingEmail,
  formatAmount,
  serviceName,
  subscriptionEmail,
  subscriptionNoticeEmail,
  type BookingLocale,
} from "./emails/booking-emails.ts";
import { BOOKING_COPY } from "./emails/booking-copy.ts";
import { sendEmail, toBase64 } from "./emails/send.ts";
import { fill } from "./emails/brand.ts";
import type { RenderedEmail } from "./emails/welcome-email.ts";
import type { BackendEnv } from "./env.ts";
import { blockOf, createGoogle, kindOf, SyncReset, type CalendarChanges, type GoogleEvent } from "./google.ts";
import { UUID, type Fetch } from "./http.ts";
import { createPaymentProvider, isProviderId, PaymentError, PROVIDER_IDS, providerById, type Charged, type CheckoutPage, type PaymentProvider, type ProviderRefund } from "./payments/index.ts";
import { clientPushCopy, ownerByHandCopy, staffTroubleCopy, type ClientPushKind, type StaffPushKind } from "./push/push-copy.ts";
import { createMarketing } from "./marketing/marketing.ts";
import { createOffers } from "./offers/offers.ts";
import { createPush } from "./push/push.ts";
import { createPaymentProblems } from "./insights/payment-problems.ts";
import { createUrgent } from "./insights/urgent.ts";
import { createWeekly } from "./insights/weekly.ts";
import { cleanSource } from "../../../src/lib/insights/visits.ts";
import { findRef } from "../../../src/lib/insights/journey.ts";
import { SWEEP_HEARTBEAT } from "./health.ts";
import { createSiteRefresh } from "./site-refresh.ts";
import { createClientAccounts, type ClientDetails } from "./client-accounts.ts";
import { createAuthAdmin, createDb, DbError, OVERLAP } from "./supabase.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** The owner can move a session up to this many days ahead, even when clients can book fewer. */
const OWNER_DAYS_AHEAD = 60;

/** The payment check asks the gateway about bookings made this recently; older ones answer from the database. */
const CHECK_GATEWAY_FOR = 2 * 24 * 60 * MINUTE;

/** A `bookings` row as the backend reads it. */
/** A file sent with session notes, as the backend received it (never stored). */
export type NoteAttachment = { name: string; bytes: Uint8Array };

export type BookingRow = {
  id: string;
  reference: string;
  user_id: string | null;
  service_slug: string;
  starts_at: string;
  ends_at: string;
  /** `ends_at` plus the gap after the session. */
  busy_until: string;
  status: BookingStatus;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  locale: string;
  details: Record<string, unknown>;
  amount_paise: number;
  meet_url: string | null;
  hold_expires_at: string | null;
  confirm_by: string | null;
  calendar_event_id: string | null;
  /** The admin who made it in the dashboard; null when the client booked online. */
  made_by: string | null;
  paid_by: BookingPaidBy;
  /** Paid directly: how, and its reference (owners read them, for invoices). */
  paid_via?: DirectPaymentMethod | null;
  paid_reference?: string | null;
  /** The consultation's price when booked online, and what offers took off (`amount_paise` is what's left to pay). */
  list_price_paise?: number | null;
  offer_id?: string | null;
  offer_label?: string | null;
  offer_discount_paise?: number;
  /** The offer as it was when booked, and a gateway's offer as the gateway reported it (owners). */
  offer_details?: BookedOffer | null;
  gateway_discount_paise?: number;
  gateway_offer?: string | null;
  gateway_offer_details?: GatewayOfferDetails | null;
  /** A combo booking: how many consultations, and its form as it was (`ComboSnapshot`); the answers are in `details.answers`. */
  combo?: unknown;
  /** A single consultation's extra questions as they were (a form list); the answers are in `details.answers`. */
  questions?: unknown;
  /** Paid with a credit of this subscription, from this line; the plan's name when booked. */
  subscription_id?: string | null;
  subscription_line?: string | null;
  plan_label?: string | null;
  /** A waiting request's grey event in Google Calendar, and a session's event changed there (`CalendarFlag`). */
  request_event_id?: string | null;
  calendar_flag?: CalendarFlag | null;
  created_at: string;
};

/** The `calendar_settings` row (backend only). */
type CalendarSettingsRow = {
  also_invite: string[];
  extra_calendars: string[];
  sync_token: string | null;
  synced_at: string | null;
  sync_error: string | null;
};

/** A `payments` row. */
export type PaymentRow = {
  id: string;
  booking_id: string;
  /** The gateway the order was made with, and its ids there. */
  provider: string;
  provider_order_id: string;
  provider_payment_id: string | null;
  /** What the gateway charged; `order_paise` is what the order asked when that was less (the gateway's own offer). */
  amount_paise: number;
  order_paise?: number | null;
  gateway_offer?: string | null;
  gateway_offer_details?: GatewayOfferDetails | null;
  refunded_paise: number;
  status: PaymentStatus;
  /** Why the last attempt failed (the gateway's words). */
  failure_reason?: string | null;
  /** The gateway's payment page and when its order stops taking payments, for a gateway that gives the page only once (PhonePe). */
  checkout_url?: string | null;
  checkout_expires_at?: string | null;
};

/** A `refunds` row (docs/booking-payments/SKILL.md → Refunds by hand). */
type RefundRow = {
  id: string;
  payment_id: string | null;
  booking_id: string | null;
  subscription_id: string | null;
  provider_refund_id: string | null;
  amount_paise: number;
  status: RefundState;
  reason: string;
  by_hand: boolean;
  via: RefundVia | null;
  reference: string | null;
  refunded_on: string | null;
  note: string | null;
  owed_paise: number;
  replaced_by_hand: boolean;
  created_at: string;
};

/** A plan or credit pack, as its refunds need it. */
type RefundedPlanRow = { id: string; email: string; contact_name: string; locale: string; snapshot: unknown; status: string; paid_by: string; amount_paise: number };

/** Each gateway's own name (a brand, the same in every language). */
const GATEWAY_NAMES: Record<string, string> = { razorpay: "Razorpay", cashfree: "Cashfree", phonepe: "PhonePe" };
const gatewayLabel = (id: string) => GATEWAY_NAMES[id] ?? id;

/** Why a refund was owed, as the owners' email words it (anything else: "Refund owed"). */
const OWED_REASONS: readonly OwedReason[] = ["declined", "client_cancelled", "owner_cancelled", "owner_refund", "time_taken"];
const owedReason = (reason: string): OwedReason => (OWED_REASONS as readonly string[]).includes(reason) ? (reason as OwedReason) : "other";

/** How money refunded by hand went back, in a booking's history (English, like the dashboard). */
const VIA_WORDS: Record<RefundVia, string> = { gateway: "on the gateway", upi: "by UPI", bank_transfer: "by bank transfer", cash: "in cash", card: "to their card", other: "another way" };

/** "15 Dec 2026": an India date in a booking's history. */
const historyDay = (day: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** A refund by hand in one line for the history: "₹5,000 · sent 15 Dec 2026 · by UPI · ref 4123 · by Siddhesh". */
const refundLine = (refund: { amountPaise: number; day: string; via: RefundVia | null; reference: string | null }, byName: string | null): string =>
  [
    formatAmount(refund.amountPaise, "en"),
    `sent ${historyDay(refund.day)}`,
    refund.via ? VIA_WORDS[refund.via] : null,
    refund.reference ? `ref ${refund.reference}` : null,
    byName ? `by ${byName}` : null,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 500);

/** What changed on a refund by hand, for the history: "₹5,000 → ₹4,000 · ref A → B · by Siddhesh" (the note changing says so, without it). */
const refundChanges = (
  before: { amountPaise: number; day: string; via: RefundVia | null; reference: string | null; note: string | null },
  after: { amountPaise: number; day: string; via: RefundVia | null; reference: string | null; note: string | null },
  byName: string | null,
): string => {
  const parts: string[] = [];
  if (before.amountPaise !== after.amountPaise) parts.push(`${formatAmount(before.amountPaise, "en")} → ${formatAmount(after.amountPaise, "en")}`);
  else parts.push(formatAmount(after.amountPaise, "en"));
  if (before.day !== after.day) parts.push(`sent ${historyDay(before.day)} → ${historyDay(after.day)}`);
  if (before.via !== after.via) parts.push(`${before.via ? VIA_WORDS[before.via] : "-"} → ${after.via ? VIA_WORDS[after.via] : "-"}`);
  if (before.reference !== after.reference) parts.push(`ref ${before.reference ?? "-"} → ${after.reference ?? "-"}`);
  if (before.note !== after.note) parts.push("note changed");
  if (byName) parts.push(`by ${byName}`);
  return parts.join(" · ").slice(0, 500);
};

/** A gateway's own offer on a payment: what it took off (0 for a cashback offer), its name, and all the gateway said about it. */
type GatewayCharge = { offPaise: number; label: string | null; details: GatewayOfferDetails };

/** A payment with its refunds started and not back yet (what the client's page shows). */
type ShownPayment = PaymentRow & { refunding_paise: number };

/** Something the caller got wrong or can't do now; routes turn it into an error response. */
export class BookingProblem extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 502 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BookingProblem";
  }
}

const iso = (instant: number) => new Date(instant).toISOString();
const q = encodeURIComponent;

/**
 * A request with nothing to charge when it's confirmed: made free by an
 * offer, or covered by a plan's credit (docs/subscriptions/SKILL.md), so it
 * has no amount and no payment.
 */
const nothingToCharge = (booking: Pick<BookingRow, "paid_by" | "amount_paise">, payment: PaymentRow | null): boolean =>
  (booking.paid_by === "free" || booking.paid_by === "subscription") && booking.amount_paise === 0 && !payment;

/** Whether the details match what the consultation asks for. */
const detailsComplete = (asks: ServiceConfig["asks"], details: BookingDetailsInput): boolean => {
  switch (asks) {
    case "birth":
      return Boolean(details.birth);
    case "couple":
      return Boolean(details.birth && details.partner);
    case "property":
      return Boolean(details.address?.trim());
    case "question":
      return Boolean(details.question?.trim());
  }
};

/**
 * What a booking keeps of what the client shared. A single consultation's
 * details as sent (its form type checked when `requireAll`), and the answers
 * to its extra questions checked against them (kept on the booking as
 * `questions`). A combo's answers checked against its form (only its own
 * fields, each the right kind; the required ones when `requireAll`;
 * Siddhesh's New booking takes what he has), with the form kept on the
 * booking so later edits to it never garble this one.
 */
const sharedDetails = (
  service: Pick<ServiceConfig, "asks" | "combo" | "questions">,
  input: BookingDetailsInput,
  requireAll: boolean,
): { details: BookingDetailsInput; combo: ComboSnapshot | null; questions: ComboFormItem[] | null } => {
  if (!service.combo) {
    if (requireAll && !detailsComplete(service.asks, input)) throw new BookingProblem(400, "missing_details", "Some details are missing.");
    const { answers, ...own } = input;
    const questions = service.questions?.length ? service.questions : null;
    if (!questions) return { details: own, combo: null, questions: null };
    const checked = checkAnswers(questions, answers, { requireAll });
    if (!checked.ok) throw new BookingProblem(400, "missing_details", "Some details are missing.");
    return { details: Object.keys(checked.answers).length > 0 ? { ...own, answers: checked.answers } : own, combo: null, questions };
  }
  const checked = checkAnswers(service.combo.form, input.answers, { requireAll });
  if (!checked.ok) throw new BookingProblem(400, "missing_details", "Some details are missing.");
  return { details: { answers: checked.answers }, combo: { consultations: service.combo.consultations, form: service.combo.form }, questions: null };
};

/** The form a booking was made with, for checking changed details: a combo's own, else the consultation's built-in one and the extra questions it was booked with. */
const formOfBooking = (booking: BookingRow, live: ServiceConfig | undefined): Pick<ServiceConfig, "asks" | "combo" | "questions"> | undefined => {
  const snapshot = snapshotOf(booking.combo);
  if (snapshot) return { asks: "question", combo: { consultations: snapshot.consultations, form: snapshot.form } };
  if (!live) return undefined;
  const questions = questionsOf(booking.questions);
  return { asks: live.asks, ...(questions ? { questions } : {}) };
};

/**
 * Everything a booking goes through, shared by the routes: open times, the
 * client's request and payment being authorised (held), the owner confirming
 * (charged, Google Calendar event with Meet) - at the asked time or another -
 * declining or rescheduling, the client cancelling (refund under the policy),
 * refunds settling, and the scheduled sweep.
 *
 * Only confirmed sessions take a time: several clients may request the same
 * one, and the owner picks. Bookings change only through `move_booking()`, so
 * every change is recorded and two changes can't cross.
 */
export const createBookingService = (env: BackendEnv, fetcher: Fetch, now: () => number = Date.now) => {
  const db = createDb(env, fetcher);
  /**
   * The gateway the `PAYMENT_PROVIDER` secret names: new orders use it until
   * an owner chooses one in Settings (`chosenGateway`). Each payment keeps the
   * one it was made with (`gatewayOf`).
   */
  const payments = createPaymentProvider(env, fetcher, now);
  /** A secret naming a gateway the backend doesn't know (a typo) turns online payments off. */
  const secretKnown = isProviderId(env.paymentProvider);
  /** One of each gateway, made once (Cashfree keeps its new orders' payment sessions); never the typo's stand-in. */
  const gateways = new Map<string, PaymentProvider>(secretKnown ? [[payments.id, payments]] : []);
  const gatewayById = (id: string): PaymentProvider | null => {
    const known = gateways.get(id) ?? providerById(env, fetcher, id, now);
    if (known) gateways.set(id, known);
    return known;
  };
  const gatewayOf = (payment: Pick<PaymentRow, "provider">): PaymentProvider => gatewayById(payment.provider) ?? payments;
  /** Online payments are on (new online bookings and payment links): a known `PAYMENT_PROVIDER` and a gateway's keys set. */
  const onlinePayments = secretKnown && PROVIDER_IDS.some((id) => gatewayById(id)?.configured);
  /** The gateway new orders use: an owner's choice in Settings (`payment_settings`), else the secret's. */
  const chosenGateway = async () => {
    // Unreadable (the table not made yet): the secret's gateway, so bookings never stop over it.
    const [row] = await db.select<{ provider: string; changed_by: string | null; changed_at: string }>("payment_settings?select=provider,changed_by,changed_at").catch((error: unknown) => {
      console.error("payment_settings not readable", error);
      return [];
    });
    return { gateway: (row && gatewayById(row.provider)) || payments, changedBy: row?.changed_by ?? null, changedAt: row?.changed_at ?? null };
  };
  /** Every gateway, as the Settings page shows it, and which new orders use. */
  const paymentGateways = async (): Promise<Omit<PaymentGatewaysResponse, "ok">> => {
    const { gateway, changedBy, changedAt } = await chosenGateway();
    return {
      current: gateway.id,
      changedBy,
      changedAt,
      gateways: PROVIDER_IDS.flatMap((id) => {
        const known = gatewayById(id);
        return known ? [{ id, configured: known.configured, canHold: known.canHold, live: known.live }] : [];
      }),
    };
  };
  /** Every gateway pinged now (a live authenticated probe), and which new orders use. For the Settings health card. */
  const paymentsHealth = async (): Promise<Omit<PaymentsHealthResponse, "ok">> => {
    const { gateway } = await chosenGateway();
    const gateways = await Promise.all(
      PROVIDER_IDS.map(async (id): Promise<PaymentHealth> => {
        const known = gatewayById(id);
        if (!known) return { id, ok: false, configured: false, live: false, latencyMs: 0, message: "Keys not set." };
        const health = await known.health().catch((error: unknown) => {
          console.error(`health probe failed for ${id}`, error);
          return { ok: false, configured: known.configured, live: known.live, latencyMs: 0, message: "The health check itself failed." };
        });
        return { id, ...health };
      }),
    );
    return { current: gateway.id, checkedAt: new Date(now()).toISOString(), gateways };
  };
  const google = createGoogle(env, fetcher, db);
  const content = createContent(db);
  const push = createPush(env, fetcher, db, now);
  const problems = createPaymentProblems(db);
  /** A thrown error's words, short (for a payment window that couldn't open). */
  const errorWords = (error: unknown): string | null => (error instanceof Error ? error.message.slice(0, 300) : null);
  const marketing = createMarketing(env, fetcher, db, now);
  const offers = createOffers(db, { now });
  /** Insights' Monday email to owners (`insights/weekly.ts`). */
  const siteRefresh = createSiteRefresh(env, fetcher, db, now);
  const weekly = createWeekly(db, (to, email, key) => sendEmail(env, fetcher, to, email, key), env.siteUrl, now);
  /** Insights' urgent pushes to everyone with Urgent alerts on (`insights/urgent.ts`). */
  const urgent = createUrgent(
    db,
    push,
    {
      gateway: gatewayLabel,
      service: async () => {
        const names = await content.serviceNames();
        return (slug: string) => serviceName(slug, "en", names);
      },
    },
    now,
  );

  /** The app's notifications, next to the emails (`push/push.ts`; nothing without VAPID keys). */
  const notifyClient = (booking: BookingRow, kind: ClientPushKind) => push.toClient(booking, kind, content.serviceNames);
  const notifyStaff = (booking: BookingRow, kind: StaffPushKind) => push.toStaff(booking, kind, content.serviceNames);

  /**
   * The booking rules now: `booking.config.ts` with the hours and session
   * rules saved in the dashboard laid over it. If they can't be read, the
   * file's values apply (the booking page keeps working).
   */
  const loadRules = async (): Promise<BookingRules> => {
    try {
      const [row] = await db.select<AvailabilityRow>("availability?select=hours,gap_minutes,step_minutes,min_notice_minutes,max_days_ahead");
      const settings = settingsFromRow(row);
      if (row && !settings) console.error("saved availability doesn't make sense; using booking.config.ts");
      return withSettings(bookingConfig, settings);
    } catch (error) {
      console.error("availability not readable; using booking.config.ts", error);
      return bookingConfig;
    }
  };

  /** The owner may move a booking to any open time, however soon, and further ahead than clients can book. */
  const ownerRulesOf = (rules: BookingRules): BookingRules => ({
    ...rules,
    minNoticeMinutes: 0,
    maxDaysAhead: Math.max(rules.maxDaysAhead, OWNER_DAYS_AHEAD),
  });

  /** A consultation that's on the site now (published price and length); hidden ones can't be booked. */
  const serviceOf = async (slug: string): Promise<ServiceConfig | undefined> =>
    (await content.services()).find((service) => service.slug === slug && !service.hidden);

  const bookingById = async (id: string) => (await db.select<BookingRow>(`bookings?select=*&id=eq.${q(id)}`))[0] ?? null;
  const paymentOf = async (bookingId: string) => (await db.select<PaymentRow>(`payments?select=*&booking_id=eq.${q(bookingId)}`))[0] ?? null;

  /** A booking's payment as the client sees it: with what's being refunded and isn't back yet (refunds to send by hand too). */
  const shownPaymentOf = async (bookingId: string): Promise<ShownPayment | null> => {
    const payment = await paymentOf(bookingId);
    if (!payment) return null;
    // Started at the gateway, or still to send by hand: on its way, as the client sees it.
    const coming = await db.select<{ amount_paise: number }>(`refunds?select=amount_paise&payment_id=eq.${q(payment.id)}&status=in.(pending,owed)`);
    return { ...payment, refunding_paise: coming.reduce((sum, row) => sum + row.amount_paise, 0) };
  };

  /** The booking's page, where a gateway that had to leave the site sends the client back. */
  const statusPageOf = (booking: BookingRow) => `${env.siteUrl}/${bookingLocale(booking.locale)}/book/status/?id=${booking.id}`;

  /** Who pays, for gateways that want the client's details on the order. */
  const customerOf = (booking: BookingRow) => ({ name: booking.contact_name, email: booking.contact_email, phone: booking.contact_phone });
  /** A `pageOnce` gateway's payment page as the payment row keeps it. */
  const pageColumns = (page: CheckoutPage | undefined) => (page ? { checkout_url: page.url, checkout_expires_at: page.expiresAt } : {});
  /** A minute's margin: a page about to run out isn't opened. */
  const PAGE_MARGIN_MS = 60_000;

  /**
   * Whether the kept page of an order can be opened (again), for a gateway
   * whose page is given only once (PhonePe, an hour at most). Returns the page
   * to open, or null when a new order is needed: the old one ran out, or it
   * failed and takes no more payments. The gateway is asked only when there's
   * a reason to (`ask`: opening it again, or its last try failed; or it ran
   * out), so a first opening costs no call. A new order is made only when
   * nothing is under way on the old one (a payment on its way could still
   * complete there): then the client waits for the payment check instead.
   */
  const keptPage = async (
    gateway: PaymentProvider,
    order: { orderId: string; url: string | null | undefined; expiresAt: string | null | undefined; ask: boolean },
    subject: { bookingId?: string; orderId?: string; email: string; provider: string; amountPaise: number },
  ): Promise<CheckoutPage | null> => {
    const expiresAt = Date.parse(order.expiresAt ?? "");
    const page = order.url && expiresAt - PAGE_MARGIN_MS > now() ? { url: order.url, expiresAt: order.expiresAt ?? iso(expiresAt) } : null;
    if (page && !order.ask) return page;
    const status = await (gateway.orderStatus?.(order.orderId) ?? gateway.attempts(order.orderId).then((attempts) => ({ state: "open" as const, attempts }))).catch(
      (error: unknown) => {
        console.error(`${gateway.id} order not readable before paying again`, error);
        throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
      },
    );
    await problems.noteAttempts(status.attempts, subject);
    const has = (...states: string[]) => status.attempts.some((attempt) => states.includes(attempt.status));
    const busy = () => new BookingProblem(409, "payment_in_progress", "A payment is already on its way. Please wait a moment.");
    if (status.state === "paid" || has("captured", "authorized")) throw busy();
    // The same order can only be paid once, so opening it again is safe whatever is under way on it.
    if (page && status.state === "open") return page;
    if (has("created")) throw busy();
    return null;
  };

  /** A booking's payment page: the kept one while its order takes payments, else a new order's for the same amount (`keptPage`). */
  const freshPage = async (booking: BookingRow, payment: PaymentRow, gateway: PaymentProvider, again: boolean): Promise<{ orderId: string; page: CheckoutPage }> => {
    const kept = await keptPage(
      gateway,
      { orderId: payment.provider_order_id, url: payment.checkout_url, expiresAt: payment.checkout_expires_at, ask: again || payment.status === "failed" },
      { bookingId: booking.id, email: booking.contact_email, provider: gateway.id, amountPaise: payment.amount_paise },
    );
    if (kept) return { orderId: payment.provider_order_id, page: kept };
    let made: { orderId: string; page?: CheckoutPage };
    try {
      made = await gateway.createOrder({
        amountPaise: payment.amount_paise,
        receipt: booking.reference,
        notes: { booking_id: booking.id, reference: booking.reference, service: booking.service_slug },
        holdForMinutes: 20,
        payBy: booking.hold_expires_at ?? iso(now() + 20 * MINUTE),
        customer: customerOf(booking),
        returnUrl: statusPageOf(booking),
      });
    } catch (error) {
      console.error(`${gateway.id} new order failed`, error);
      await problems.note({ kind: "not_opened", bookingId: booking.id, email: booking.contact_email, provider: gateway.id, attempt: `order-${booking.id}-${now()}`, reason: errorWords(error), amountPaise: payment.amount_paise });
      throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
    }
    if (!made.page) throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
    // Only while the old order is still the one kept: two clicks at once make one new order count.
    // Waiting again, so the payment check doesn't stop at the old order's failure (the history keeps it).
    const [moved] = await db.update<PaymentRow>(
      `payments?id=eq.${q(payment.id)}&provider_order_id=eq.${q(payment.provider_order_id)}&status=in.(created,failed)`,
      { provider_order_id: made.orderId, ...pageColumns(made.page), status: "created", provider_payment_id: null, failure_reason: null, failed_at: null },
    );
    if (!moved) throw new BookingProblem(409, "payment_in_progress", "A payment for this booking is already on its way. Please wait a moment.");
    return { orderId: made.orderId, page: made.page };
  };

  const move = async (
    booking: { id: string },
    from: BookingStatus[],
    to: BookingStatus,
    kind: string,
    options: { note?: string; patch?: Record<string, unknown> } = {},
  ): Promise<BookingRow | null> => {
    const moved = await db.rpc<BookingRow[]>("move_booking", {
      p_id: booking.id,
      p_from: from,
      p_to: to,
      p_kind: kind,
      p_note: options.note ?? null,
      p_patch: options.patch ?? {},
    });
    const row = moved[0] ?? null;
    // A request that stops waiting takes its grey calendar event with it.
    if (row && to !== "awaiting_approval" && row.request_event_id) await dropRequestEvent(row);
    return row;
  };

  /** A line in a booking's history for a step that doesn't change its status (a payment that failed, money received…). */
  const noteOn = async (bookingId: string, kind: string, note: string | null = null) => {
    const booking = await bookingById(bookingId);
    if (booking) await db.insert("booking_events", { booking_id: booking.id, kind, from_status: booking.status, to_status: booking.status, note });
  };

  /**
   * A held payment was charged: recorded once, by whichever sees it first
   * (Siddhesh confirming, or the gateway's webhook), with "Payment received"
   * in the booking's history.
   */
  const markReceived = async (payment: PaymentRow, patch: Record<string, string> = {}) => {
    const changed = await db.update(`payments?id=eq.${payment.id}&status=eq.authorized`, { status: "captured", captured_at: iso(now()), ...patch });
    if (changed.length > 0) await noteOn(payment.booking_id, "payment_received");
  };

  /** The held payment couldn't be charged: why, in the booking's history (never throws, so the real problem is what's reported). */
  const noteChargeFailed = (payment: PaymentRow, error: unknown) =>
    noteOn(payment.booking_id, "capture_failed", error instanceof Error ? error.message.slice(0, 300) : null).catch((noteError: unknown) => console.error("history not noted", noteError));

  /** Sends one email (Brevo or Resend); never throws, as a failed email mustn't undo a booking. */
  const send = async (to: string, email: RenderedEmail, key: string) => {
    await sendEmail(env, fetcher, to, email, key);
  };

  /** The name the team knows an admin by: their name on the Team page, else their email (null when unknown). */
  const adminName = async (adminId: string): Promise<string | null> => {
    const [admin] = await db.select<{ email: string }>(`profiles?select=email&id=eq.${q(adminId)}`);
    if (!admin) return null;
    const [team] = await db.select<{ name: string }>(`admin_emails?select=name&email=eq.${q(admin.email.toLowerCase())}`);
    return team?.name?.trim() || admin.email;
  };

  /** The website visit a booking or plan order was made in (Insights → Tracking): both IDs, or none. */
  const visitColumns = (input: { visitor?: string; visit?: string }) =>
    input.visitor && input.visit ? { visitor_id: input.visitor.toLowerCase(), visit_id: input.visit.toLowerCase() } : {};

  /** The visit behind a WhatsApp ref the team pasted ("Website code: VL-7K2QM8", or an older "VL-7K2Q"): its IDs, or null when no visit had it. Never throws. */
  const visitByRef = async (text: string | undefined): Promise<{ visitor_id: string; visit_id: string } | null> => {
    const ref = text ? findRef(text) : null;
    if (!ref) return null;
    try {
      const found = await db.rpc<{ visit?: string; visitor?: string } | null>("visit_by_ref", { p_ref: ref });
      return found?.visit && found.visitor ? { visitor_id: found.visitor, visit_id: found.visit } : null;
    } catch (error) {
      console.error("website ref not looked up", error);
      return null;
    }
  };

  /** Clients' accounts and profiles, for those the team adds (`client-accounts.ts`). */
  const accounts = createClientAccounts(db, createAuthAdmin(env, fetcher), adminName, now);

  /**
   * Keeps a client the team typed in while booking for them or giving them a
   * plan: their account and profile (made now if they have none, noted as
   * added by the team), so they're on the Clients list from then on; what's on
   * a profile already stays. Never throws: the booking or plan is what matters.
   */
  const saveClient = async (client: ClientDetails, adminId: string) => {
    if (!client.name.trim()) return;
    try {
      await accounts.ensure(client, adminId, { mark: "made" });
    } catch (error) {
      console.error("client not saved", error);
    }
  };

  /**
   * Who gets the team's booking emails (`admin_emails.notify`; by default the
   * owners), each with the language of their profile.
   */
  const owners = async (): Promise<{ email: string; owner: boolean; locale: BookingLocale }[]> => {
    const team = await db.select<{ email: string; is_owner: boolean; notify?: boolean | null }>("admin_emails?select=email,is_owner,notify");
    const rows = team.filter((row) => row.notify ?? row.is_owner);
    if (rows.length === 0) return [];
    const list = rows.map((row) => `"${row.email}"`).join(",");
    const profiles = await db.select<{ email: string; locale: string }>(`profiles?select=email,locale&email=in.(${q(list)})`);
    return rows.map((row) => ({ email: row.email, owner: row.is_owner, locale: bookingLocale(profiles.find((profile) => profile.email === row.email)?.locale) }));
  };

  const emailOwners = async (make: (locale: BookingLocale) => RenderedEmail, key: string) => {
    try {
      for (const owner of await owners()) await send(owner.email, make(owner.locale), `${key}-${owner.email}`);
    } catch (error) {
      console.error(`owner email ${key} failed`, error);
    }
  };

  /**
   * Emails each claimed booking (`claim` marks them in the database, so a
   * booking is emailed once); a sent one goes in the booking's history as
   * `kind`, a failed one is given back for the next sweep. Never throws: these
   * emails mustn't stop the sweep.
   */
  const emailClaimed = async (
    claim: () => Promise<BookingRow[]>,
    make: (booking: BookingRow, names: Awaited<ReturnType<typeof content.serviceNames>>) => Promise<RenderedEmail> | RenderedEmail,
    kind: "reminder_sent" | "review_asked",
    release: Record<string, null>,
  ): Promise<number> => {
    try {
      const due = await claim();
      if (due.length === 0) return 0;
      const names = await content.serviceNames();
      let sent = 0;
      for (const booking of due) {
        const ok = await sendEmail(env, fetcher, booking.contact_email, await make(booking, names), `${kind}-${booking.id}-${booking.starts_at}`);
        if (ok) {
          sent += 1;
          await db.insert("booking_events", { booking_id: booking.id, kind, from_status: booking.status, to_status: booking.status });
          if (kind === "reminder_sent") await notifyClient(booking, "reminder");
        } else {
          await db.update(`bookings?id=eq.${q(booking.id)}`, release);
        }
      }
      return sent;
    } catch (error) {
      console.error(`${kind} emails failed`, error);
      return 0;
    }
  };

  /** The day before a confirmed session: how to get ready, the Meet link, WhatsApp for another time. */
  const sendReminders = () => {
    let whatsapp: Promise<string> | undefined;
    return emailClaimed(
      () =>
        db.rpc<BookingRow[]>("claim_reminders", {
          p_before: `${sessionEmails.reminderHoursBefore} hours`,
          p_min_ahead: `${sessionEmails.reminderMinMinutesAhead} minutes`,
        }),
      async (booking, names) => sessionReminderEmail({ booking, siteUrl: env.siteUrl, names, whatsapp: await (whatsapp ??= content.whatsapp()) }),
      "reminder_sent",
      { reminded_for: null },
    );
  };

  /** A few hours after a completed session, in the daytime (India time): would they share a few words? */
  const askForReviews = async () => {
    const hour = new Date(now() + bookingConfig.utcOffsetMinutes * MINUTE).getUTCHours();
    const [from, to] = sessionEmails.reviewSendHours;
    if (hour < from || hour >= to) return 0;
    return emailClaimed(
      () =>
        db.rpc<BookingRow[]>("claim_review_requests", {
          p_after: `${sessionEmails.reviewHoursAfter} hours`,
          p_within: `${sessionEmails.reviewWithinDays} days`,
          p_quiet: `${sessionEmails.reviewQuietDays} days`,
        }),
      (booking, names) => reviewRequestEmail({ booking, siteUrl: env.siteUrl, names }),
      "review_asked",
      { review_asked_at: null },
    );
  };

  /** Times taken by confirmed sessions (with their gap). Requests don't block anyone. */
  const takenTimes = async (from: number, to: number, except?: string): Promise<BusyInterval[]> => {
    const rows = await db.select<{ id: string; starts_at: string; busy_until: string }>(
      `bookings?select=id,starts_at,busy_until&status=eq.confirmed&busy_until=gt.${q(iso(from))}&starts_at=lt.${q(iso(to))}`,
    );
    return rows.filter((row) => row.id !== except).map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.busy_until) }));
  };

  /** Time off saved in the dashboard (none when it can't be read). */
  const timeOff = async (from: number, to: number): Promise<BusyInterval[]> => {
    try {
      const rows = await db.select<{ starts_at: string; ends_at: string }>(
        `time_off?select=starts_at,ends_at&ends_at=gt.${q(iso(from))}&starts_at=lt.${q(iso(to))}`,
      );
      return rows.map((row) => ({ start: Date.parse(row.starts_at), end: Date.parse(row.ends_at) }));
    } catch (error) {
      console.error("time off not readable", error);
      return [];
    }
  };

  /** The calendar settings (defaults while none are saved). */
  const calendarSettings = async (): Promise<CalendarSettingsRow> =>
    (await db.select<CalendarSettingsRow>("calendar_settings?select=also_invite,extra_calendars,sync_token,synced_at,sync_error"))[0] ?? {
      also_invite: [],
      extra_calendars: [],
      sync_token: null,
      synced_at: null,
      sync_error: null,
    };

  /**
   * Google's side of booking times: busy events in the booking calendar and
   * in the other calendars it reads (free/busy only), and its "Available"
   * events, which open times beyond the weekly hours. When moving a booking,
   * its own event doesn't count, nor its copy in another calendar (an "Also
   * invite" calendar shows the session as busy at exactly its time). Nothing
   * when Google isn't connected.
   */
  const googleTimes = async (from: number, to: number, moving?: BookingRow): Promise<{ busy: BusyInterval[]; open: BusyInterval[] }> => {
    if (!google.configured || !(await google.connected())) return { busy: [], open: [] };
    const settings = await calendarSettings();
    const [blocks, others] = await Promise.all([
      google.events(from, to),
      google.freeBusy(settings.extra_calendars, from, to).catch((error: unknown) => {
        console.error("Google free/busy of other calendars failed", error);
        return new Map<string, BusyInterval[] | null>();
      }),
    ]);
    const stretch = (block: GoogleBlock) => ({ start: Date.parse(block.start), end: Date.parse(block.end) });
    const ownCopy = (interval: BusyInterval) => Boolean(moving) && interval.start === Date.parse(moving?.starts_at ?? "") && interval.end === Date.parse(moving?.ends_at ?? "");
    return {
      busy: [
        ...blocks.filter((block) => block.id !== moving?.calendar_event_id && (block.kind === "busy" || block.kind === "own" || block.kind === "session")).map(stretch),
        ...[...others.values()].flatMap((busy) => busy ?? []).filter((interval) => !ownCopy(interval)),
      ],
      open: blocks.filter((block) => block.kind === "available").map(stretch),
    };
  };

  /**
   * What decides open times across the rules' booking window: confirmed
   * sessions, time off and Google's busy times, and Google's "Available"
   * stretches. When moving a booking, its own time and calendar event don't
   * count. If Google can't be reached, times are offered without it
   * (Siddhesh confirms each one).
   */
  const busyTimes = async (rules: BookingRules, moving?: BookingRow): Promise<{ busy: BusyInterval[]; open: BusyInterval[] }> => {
    const { from, to } = bookingWindow(rules, now());
    const [taken, away, calendar] = await Promise.all([
      takenTimes(from, to, moving?.id),
      timeOff(from, to),
      googleTimes(from, to, moving).catch((error: unknown) => {
        console.error("Google Calendar failed; offering times without it", error);
        return { busy: [], open: [] };
      }),
    ]);
    return { busy: [...taken, ...away, ...calendar.busy], open: calendar.open };
  };

  const durationOf = (booking: BookingRow) => Date.parse(booking.ends_at) - Date.parse(booking.starts_at);

  /** Open times the owner can move a booking to (no minimum notice). */
  const ownerTimesFor = async (booking: BookingRow): Promise<AvailabilityDay[]> => {
    const rules = ownerRulesOf(await loadRules());
    return openSlots({ rules, durationMinutes: durationOf(booking) / MINUTE, now: now(), ...(await busyTimes(rules, booking)) });
  };

  /** The confirmed session (other than this booking) already in a stretch of time, gap included. */
  const confirmedIn = async (bookingId: string, start: number, busyUntil: number) =>
    (
      await db.select<{ id: string }>(
        `bookings?select=id&status=eq.confirmed&starts_at=lt.${q(iso(busyUntil))}&busy_until=gt.${q(iso(start))}`,
      )
    ).find((row) => row.id !== bookingId) ?? null;

  /** The gap kept after a booking's session. */
  const gapOf = (booking: BookingRow) => Date.parse(booking.busy_until) - Date.parse(booking.ends_at);

  /** A booking Siddhesh made with a payment link, still open for paying. */
  const payable = (booking: BookingRow): boolean =>
    booking.status === "held" && booking.made_by !== null && booking.hold_expires_at !== null && Date.parse(booking.hold_expires_at) > now();

  const toPublic = (booking: BookingRow, payment: ShownPayment | PaymentRow | null, directRefundedPaise = 0): PublicBooking => ({
    id: booking.id,
    reference: booking.reference,
    serviceSlug: booking.service_slug,
    startsAt: booking.starts_at,
    endsAt: booking.ends_at,
    status: booking.status,
    amountPaise: booking.amount_paise,
    meetUrl: booking.status === "confirmed" ? booking.meet_url : null,
    holdExpiresAt: booking.status === "held" ? booking.hold_expires_at : null,
    confirmBy: booking.status === "awaiting_approval" ? booking.confirm_by : null,
    payment: payment
      ? {
          status: payment.status,
          refundedPaise: payment.refunded_paise,
          refundingPaise: "refunding_paise" in payment ? payment.refunding_paise : 0,
          failureReason: payment.failure_reason ?? null,
        }
      : null,
    paidBy: booking.paid_by,
    directRefundedPaise,
    payLink: payable(booking),
    consultations: snapshotOf(booking.combo)?.consultations ?? null,
    plan: booking.paid_by === "subscription" ? (booking.plan_label ?? null) : null,
    pricePaise: booking.list_price_paise ?? booking.amount_paise + (booking.gateway_discount_paise ?? 0),
    offer: booking.offer_label && booking.offer_discount_paise ? { label: booking.offer_label, discountPaise: booking.offer_discount_paise } : null,
    gatewayOffer: booking.gateway_discount_paise ? { label: booking.gateway_offer ?? null, discountPaise: booking.gateway_discount_paise } : null,
  });

  const publicById = async (id: string): Promise<PublicBooking> => {
    const booking = await bookingById(id);
    if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
    // Paid directly: what Siddhesh has refunded by hand.
    const direct = booking.paid_by === "outside" ? await db.select<{ amount_paise: number }>(`refunds?select=amount_paise&booking_id=eq.${q(id)}&payment_id=is.null&status=eq.processed`) : [];
    return toPublic(booking, await shownPaymentOf(id), direct.reduce((sum, row) => sum + row.amount_paise, 0));
  };

  const refundsOf = (filter: string) => db.select<RefundRow>(`refunds?select=*&${filter}&order=created_at.asc`);
  const countsOf = (rows: RefundRow[]) => rows.map((row) => ({ amountPaise: row.amount_paise, status: row.status, reason: row.reason }));

  /** An online payment's refunds, their sums, and the refund still to send by hand (one at most). */
  const paymentRefunds = async (payment: PaymentRow) => {
    const rows = await refundsOf(`payment_id=eq.${q(payment.id)}`);
    return { rows, sums: refundSums(payment.amount_paise, countsOf(rows)), owed: rows.find((row) => row.status === "owed") ?? null };
  };

  /** The refund still to send by hand set to `amountPaise`: made when there's none, gone at 0. */
  const setOwed = async (payment: PaymentRow, owed: RefundRow | null, amountPaise: number, reason: string) => {
    if (owed && amountPaise <= 0) await db.remove(`refunds?id=eq.${q(owed.id)}`);
    else if (owed && owed.amount_paise !== amountPaise) await db.update(`refunds?id=eq.${q(owed.id)}`, { amount_paise: amountPaise });
    else if (!owed && amountPaise > 0) {
      await db.insert("refunds", { payment_id: payment.id, booking_id: payment.booking_id, amount_paise: amountPaise, status: "owed", reason: reason.slice(0, 200), by_hand: true });
    }
  };

  /** A charged payment's refunded total and state, from its refunds done (after a refund by hand changed). */
  const syncPayment = async (payment: PaymentRow) => {
    const { sums } = await paymentRefunds(payment);
    const total = Math.min(payment.amount_paise, sums.givenPaise);
    await db.update(`payments?id=eq.${q(payment.id)}`, { refunded_paise: total, status: total >= payment.amount_paise ? "refunded" : "captured" });
  };

  /**
   * A booking waiting for its refund (`refund_pending`) moves on once nothing
   * is owed or on its way: refunded, or cancelled when nothing went back (the
   * refund wasn't owed after all). One refunded waits again when money is
   * owed again (a refund by hand removed or lowered). Returns whether it moved
   * (the move is the history's line then).
   */
  const settleBooking = async (booking: { id: string; status: BookingStatus }, sums: RefundSums, kind: string, note?: string): Promise<boolean> => {
    if (booking.status === "refund_pending" && sums.owedPaise === 0 && sums.comingPaise === 0) {
      return Boolean(await move(booking, ["refund_pending"], sums.givenPaise > 0 ? "refunded" : "cancelled", kind, { note }));
    }
    if (booking.status === "refunded" && sums.owedPaise > 0) return Boolean(await move(booking, ["refunded"], "refund_pending", kind, { note }));
    return false;
  };

  /** Owners only (it's money), on each owner's email and devices. Never throws. */
  const tellOwners = async (make: (locale: BookingLocale) => RenderedEmail, key: string, message: { title: string; body: string; url: string; tag: string }) => {
    try {
      for (const owner of (await owners()).filter((row) => row.owner)) await send(owner.email, make(owner.locale), `${key}-${owner.email}`);
    } catch (error) {
      console.error(`owners email ${key} failed`, error);
    }
    await push.toOwnersMessage(message);
  };

  /**
   * The gateway didn't take a refund the site owes (PhonePe gives no refunds
   * to some accounts; a refund can also fail later): it becomes a refund to
   * send by hand, settled when an owner marks it refunded. What was owed
   * already is part of it. Noted in the booking's history; the owners are
   * emailed (with the gateway's order and payment ids) and told on their
   * devices. Never throws: the booking goes ahead either way.
   */
  const oweRefund = async (booking: BookingRow, payment: PaymentRow, amountPaise: number, reason: string, error: unknown) => {
    const said = error instanceof Error ? error.message.slice(0, 200) : null;
    try {
      const { sums, owed } = await paymentRefunds(payment);
      const owing = owedAfterRefusal(sums, amountPaise);
      if (owing <= 0) return;
      await setOwed(payment, owed, owing, owed?.reason || reason);
      await noteOn(booking.id, "refund_owed", [formatAmount(owing, "en"), said].filter(Boolean).join(" · ").slice(0, 500));
      const gateway = gatewayLabel(payment.provider);
      const ctx = await context(booking);
      const amount = formatAmount(owing, "en");
      await tellOwners(
        (locale) =>
          ownerRefundByHandEmail({ ...ctx, locale, refundPaise: owing, gateway, orderId: payment.provider_order_id, paymentId: payment.provider_payment_id, reason: owedReason(reason), said }),
        `refund-owed-${booking.id}-${now()}`,
        {
          title: fill(ownerByHandCopy.title, { name: booking.contact_name.split(" ")[0] ?? booking.contact_name }),
          body: fill(ownerByHandCopy.body, { amount, gateway }),
          url: `/dashboard/booking/?id=${booking.id}`,
          tag: `refund-${booking.id}`,
        },
      );
    } catch (recordError) {
      console.error(`refund owed for ${booking.id} not recorded`, recordError);
    }
  };

  /**
   * Records a gateway refund (new or updated). New money going back settles
   * what's owed first. A refund the gateway made that we didn't start (on its
   * own dashboard), for the amount of one already recorded by hand, is that
   * one. One that fails is owed instead (to send by hand). Once processed:
   * the payment's total, and the booking settled when nothing's left to come.
   * Refunds marked done by hand don't change with the gateway's later word.
   */
  const settleRefund = async (provider: string, refund: ProviderRefund, reason = "") => {
    let payment = refund.paymentId ? (await db.select<PaymentRow>(`payments?select=*&provider=eq.${q(provider)}&provider_payment_id=eq.${q(refund.paymentId)}`))[0] : undefined;
    // A refund webhook without the payment's id (PhonePe sends the order and our refund id): the payment the refund was started on.
    if (!payment && refund.id) {
      const [started] = await db.select<{ payment_id: string }>(`refunds?select=payment_id&provider_refund_id=eq.${q(refund.id)}`);
      if (started) payment = (await db.select<PaymentRow>(`payments?select=*&id=eq.${q(started.payment_id)}&provider=eq.${q(provider)}`))[0];
    }
    if (!payment) return;
    const { status } = refund;
    const [before] = await db.select<RefundRow>(`refunds?select=*&provider_refund_id=eq.${q(refund.id)}`);
    if (before && (before.by_hand || before.replaced_by_hand)) {
      console.error(`refund ${refund.id} is recorded by hand; the gateway's "${status}" is left as it is`);
      return;
    }
    // A held payment the gateway lets go isn't a refund.
    const releasing = payment.status === "authorized";
    if (before) {
      await db.update(`refunds?id=eq.${q(before.id)}`, { status });
    } else {
      if (!reason && !releasing && status !== "failed") {
        const [same] = await db.select<RefundRow>(
          `refunds?select=*&payment_id=eq.${q(payment.id)}&by_hand=is.true&status=eq.processed&provider_refund_id=is.null&amount_paise=eq.${refund.amountPaise}&limit=1`,
        );
        if (same) {
          await db.update(`refunds?id=eq.${q(same.id)}`, { provider_refund_id: refund.id });
          return;
        }
      }
      const owed = !releasing && status !== "failed" ? (await paymentRefunds(payment)).owed : null;
      if (owed) await setOwed(payment, owed, owed.amount_paise - owedPartOf(owed.amount_paise, refund.amountPaise), owed.reason);
      try {
        await db.insert("refunds", {
          payment_id: payment.id,
          booking_id: payment.booking_id,
          provider_refund_id: refund.id,
          amount_paise: refund.amountPaise,
          status,
          reason: reason || (releasing ? "released" : ""),
        });
      } catch (error) {
        if (owed) await setOwed(payment, (await paymentRefunds(payment)).owed, owed.amount_paise, owed.reason).catch(() => undefined);
        // More back than was paid: already recorded (by hand, before the gateway told us).
        if (error instanceof DbError && error.message.includes("refund_too_much")) {
          console.error(`refund ${refund.id} goes past what was paid; not recorded`);
          return;
        }
        throw error;
      }
    }
    // A refund that fails (now, or later as the gateway says): noted once, and owed to send by hand.
    if (status === "failed" && before?.status !== "failed") {
      await noteOn(payment.booking_id, "refund_failed", refund.id);
      const booking = await bookingById(payment.booking_id);
      if (booking && !releasing) await oweRefund(booking, payment, refund.amountPaise, before?.reason || reason || "owner_refund", new Error(`${gatewayLabel(provider)} said the refund failed.`));
    }
    if (status !== "processed") return;
    const processed = await db.select<{ amount_paise: number }>(`refunds?select=amount_paise&payment_id=eq.${payment.id}&status=eq.processed`);
    const total = Math.min(payment.amount_paise, processed.reduce((sum, row) => sum + row.amount_paise, 0));
    // A held payment given back (the request didn't go ahead): "Money returned to the client", once.
    const changed = await db.update(`payments?id=eq.${payment.id}${releasing ? "&status=eq.authorized" : ""}`, {
      refunded_paise: total,
      ...(total >= payment.amount_paise ? { status: "refunded" } : {}),
    });
    if (releasing && changed.length > 0) await noteOn(payment.booking_id, "payment_released");
    // Waiting for its refund: settled once nothing more is owed or on its way.
    const { sums } = await paymentRefunds(payment);
    if (sums.owedPaise === 0 && sums.comingPaise === 0) await move({ id: payment.booking_id }, ["refund_pending"], "refunded", "refund_processed", { note: refund.id });
  };

  /**
   * Refunds part or all of a charged payment at its gateway and records it.
   * When the gateway doesn't take it, it's owed instead: a refund to send by
   * hand (`oweRefund`). Never throws for the gateway: what's owed goes back
   * either way, and the booking goes ahead.
   */
  const refund = async (booking: BookingRow, payment: PaymentRow, amountPaise: number, reason: string): Promise<"started" | "by_hand"> => {
    let result: ProviderRefund;
    try {
      if (!payment.provider_payment_id) throw new Error("This booking has no charged payment.");
      result = await gatewayOf(payment).refund({ orderId: payment.provider_order_id, paymentId: payment.provider_payment_id }, amountPaise, { booking_id: booking.id, reason });
    } catch (error) {
      console.error("refund failed", error);
      await oweRefund(booking, payment, amountPaise, reason, error);
      return "by_hand";
    }
    // Recorded against the payment we refunded, whatever the gateway's reply says (a refund it failed at once is owed there).
    await settleRefund(payment.provider, { ...result, paymentId: payment.provider_payment_id }, reason).catch((error: unknown) => console.error("refund not recorded", error));
    return result.status === "failed" ? "by_hand" : "started";
  };

  /**
   * A request that won't go ahead (declined, cancelled, not confirmed in
   * time): a held payment simply lapses, and the gateway gives it back by
   * itself. One already charged (a gateway that can't hold) is refunded in
   * full, or owed by hand when the gateway won't. Returns what goes back, or
   * undefined when it was released.
   */
  const giveBack = async (booking: BookingRow, reason: string): Promise<number | undefined> => {
    const payment = await paymentOf(booking.id);
    if (payment?.status !== "captured") return undefined;
    const amount = (await paymentRefunds(payment)).sums.canRefundPaise;
    if (amount <= 0) return undefined;
    await refund(booking, payment, amount, reason);
    return amount;
  };

  /** A refund by hand as typed, checked: at least ₹1, the day (today or earlier, India time), the reference cleaned, the note trimmed. */
  const cleanByHand = (input: RefundByHandEdit) => {
    if (input.amountPaise < REFUND_MIN_PAISE) throw new BookingProblem(400, "too_little", "Refund at least ₹1.");
    const day = cleanRefundDay(input.refundedOn, istDate(now()));
    if (!day) throw new BookingProblem(400, "bad_day", "Choose the day it was sent: today or earlier.");
    return { refunded_on: day, via: input.via ?? null, reference: cleanReference(input.reference), note: input.note?.trim().slice(0, 400) || null };
  };

  /** The database refused a refund past what was paid (two at once): said plainly. */
  const refundProblem = (error: unknown) =>
    error instanceof DbError && error.message.includes("refund_too_much") ? new BookingProblem(409, "too_much", "That's more than what's left to refund. Reload the page.") : error;

  type RefundTarget = { payment: PaymentRow | null; paidPaise: number; rows: RefundRow[] };

  /** What a booking can have refunded by hand: its charged online payment, or what was paid to Siddhesh directly; null when nothing was paid. */
  const refundTargetOf = async (booking: BookingRow): Promise<RefundTarget | null> => {
    if (booking.paid_by === "online") {
      const payment = await paymentOf(booking.id);
      if (!payment?.provider_payment_id || !["captured", "refunded"].includes(payment.status)) return null;
      const rows = await refundsOf(`payment_id=eq.${q(payment.id)}`);
      // A held payment the gateway let go was never charged.
      if (rows.some((row) => row.reason === "released")) return null;
      return { payment, paidPaise: payment.amount_paise, rows };
    }
    if (booking.paid_by === "outside" && booking.amount_paise > 0) {
      return { payment: null, paidPaise: booking.amount_paise, rows: await refundsOf(`booking_id=eq.${q(booking.id)}&payment_id=is.null`) };
    }
    return null;
  };

  /** A booking's refund sums now: its payment's, or (paid directly) its own. */
  const targetSums = async (booking: BookingRow, payment: PaymentRow | null): Promise<RefundSums> =>
    payment ? (await paymentRefunds(payment)).sums : refundSums(booking.amount_paise, countsOf(await refundsOf(`booking_id=eq.${q(booking.id)}&payment_id=is.null`)));

  /** A refund sent by hand and what it's for: a booking (with its payment when online) or a plan. */
  const byHandRefund = async (refundId: string) => {
    const [row] = await db.select<RefundRow>(`refunds?select=*&id=eq.${q(refundId)}`);
    if (!row?.by_hand || row.status !== "processed") throw new BookingProblem(404, "not_found", "No such refund by hand. Reload the page.");
    if (row.subscription_id) {
      const [plan] = await db.select<RefundedPlanRow>(`client_subscriptions?select=id,email,contact_name,locale,snapshot,status,paid_by,amount_paise&id=eq.${q(row.subscription_id)}`);
      if (!plan) throw new BookingProblem(404, "not_found", "No such plan.");
      return { row, target: { booking: null, plan, payment: null, paidPaise: plan.amount_paise, rows: await refundsOf(`subscription_id=eq.${q(plan.id)}`) } };
    }
    const booking = row.booking_id ? await bookingById(row.booking_id) : null;
    if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
    const target = await refundTargetOf(booking);
    if (!target) throw new BookingProblem(409, "not_refundable", "This booking has nothing paid to refund.");
    return { row, target: { booking, plan: null, ...target } };
  };

  /** The client hears of a refund sent by hand: an email in their language, and their app. */
  const tellRefundSent = async (booking: BookingRow, refund: SentRefund) => {
    await send(booking.contact_email, refundSentEmail({ ...(await context(booking)), refund }), `refund-sent-${booking.id}-${now()}`);
    await notifyClient(booking, "refundSent");
  };

  /** The client hears of a plan's refund sent by hand (and that it ended, when it did): an email and their app. */
  const tellPlanRefundSent = async (plan: RefundedPlanRow, refund: SentRefund, cancelled: boolean) => {
    const snapshot = cleanSnapshot(plan.snapshot);
    const nameIn = (locale: string) => (snapshot ? planWordsIn(snapshot.name, locale) : "");
    await send(plan.email, planRefundSentEmail({ contact_name: plan.contact_name, locale: plan.locale, plan: nameIn(plan.locale), cancelled }, refund, env.siteUrl), `plan-refund-${plan.id}-${now()}`);
    await push.toEmail(plan.email, (locale) => ({
      title: clientPushCopy[locale].refundSent.title,
      body: fill(clientPushCopy[locale].refundSent.body, { service: nameIn(locale) }),
      url: `/${locale}/account/#plans`,
      tag: `plan-${plan.id}`,
    }));
  };

  const removeCalendarEvent = async (booking: BookingRow) => {
    if (!booking.calendar_event_id) return;
    await google.deleteEvent(booking.calendar_event_id).catch((error: unknown) => console.error("calendar event not removed", error));
  };

  /**
   * A Google Meet for a confirmed session that has no link: a calendar event
   * with Meet (Google invites the client), or a Meet added to its event when
   * Google made the event without one. The event is kept even when Google
   * gives no link (`meet_url` null then).
   */
  const googleMeetFor = async (booking: BookingRow): Promise<{ meet_url: string | null; calendar_event_id: string }> => {
    if (booking.calendar_event_id) {
      return { meet_url: await google.addMeetToEvent(booking.calendar_event_id, `${booking.id}-meet`), calendar_event_id: booking.calendar_event_id };
    }
    const event = await meetEventFor(booking, Date.parse(booking.starts_at), Date.parse(booking.ends_at));
    if (!event.meetUrl) await db.update(`bookings?id=eq.${q(booking.id)}`, { calendar_event_id: event.eventId });
    return { meet_url: event.meetUrl, calendar_event_id: event.eventId };
  };

  /** A session's new meeting link: saved (once), noted in its history, emailed and sent to the client. Null if it changed meanwhile. */
  const saveMeet = async (booking: BookingRow, patch: Record<string, string>): Promise<BookingRow | null> => {
    const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}&status=eq.confirmed&meet_url=is.null`, patch);
    if (!updated) return null;
    await db.insert("booking_events", { booking_id: booking.id, kind: "meet_added", from_status: "confirmed", to_status: "confirmed" });
    await send(updated.contact_email, meetLinkEmail(await context(updated)), `meet-${updated.id}`);
    await notifyClient(updated, "meet");
    return updated;
  };

  /**
   * Every confirmed session still to come without a meeting link gets a
   * Google Meet by itself (Google wasn't connected or failed when it was
   * confirmed, or gave no link): the soonest first, a few per sweep. A link
   * Siddhesh pasted is never replaced. Returns how many were added.
   */
  const fillMissingMeets = async (): Promise<number> => {
    if (!google.configured || !(await google.connected())) return 0;
    const missing = await db.select<BookingRow>(`bookings?select=*&status=eq.confirmed&meet_url=is.null&ends_at=gt.${q(iso(now()))}&order=starts_at.asc&limit=10`);
    let added = 0;
    for (const booking of missing) {
      try {
        const made = await googleMeetFor(booking);
        if (made.meet_url && (await saveMeet(booking, { meet_url: made.meet_url, calendar_event_id: made.calendar_event_id }))) added += 1;
      } catch (error) {
        console.error(`Meet not added for ${booking.id}; trying again next sweep`, error);
      }
    }
    return added;
  };

  /** A payment that didn't go through an hour ago, as the follow-ups need it; null when it was paid since or can't be paid any more. */
  type Followup = { booking_id: string | null; plan_order_id: string | null; email: string; tries: number; last_category: PaymentTrouble["category"]; last_reason: string | null };
  const troubleOf = async (row: Followup): Promise<Omit<PaymentTrouble, "whatsapp"> | null> => {
    const base = { tries: row.tries, category: row.last_category, reason: row.last_reason };
    if (row.booking_id) {
      const booking = await bookingById(row.booking_id);
      if (!booking) return null;
      const locale = bookingLocale(booking.locale);
      const what = serviceName(booking.service_slug, locale, await content.serviceNames());
      const person = { locale, name: booking.contact_name, email: booking.contact_email, what, when: booking.starts_at };
      // A payment link the team sent, still open: pay it by its deadline.
      if (payable(booking)) return { ...person, ...base, open: "link", deadline: booking.hold_expires_at, payUrl: statusPageOf(booking) };
      if (booking.made_by !== null || (booking.status !== "held" && booking.status !== "expired")) return null;
      // Booked again since (another time, another consultation): nothing to chase.
      const later = await db.select<{ id: string }>(
        `bookings?select=id&contact_email=eq.${q(booking.contact_email)}&created_at=gt.${q(booking.created_at)}&status=in.(awaiting_approval,confirmed,completed,no_show)&limit=1`,
      );
      if (later.length > 0) return null;
      // Their time still free to book again, or (taken or passed) other times.
      const service = await serviceOf(booking.service_slug);
      if (!service) return null;
      const rules = await loadRules();
      const free = isOpenSlot({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) }, booking.starts_at);
      return { ...person, ...base, open: free ? "time" : "another", deadline: null, payUrl: `${env.siteUrl}/${locale}/book/${booking.service_slug}/` };
    }
    if (!row.plan_order_id) return null;
    const [order] = await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(row.plan_order_id)}`);
    if (!order) return null;
    const locale = bookingLocale(order.locale);
    const named = planWordsIn(order.snapshot.name, locale);
    const person = { locale, name: order.contact_name, email: order.email, when: null };
    if (order.kind === "credits") {
      const state = creditLinkState(order);
      if (state !== "waiting" && state !== "failed") return null;
      const unnamed = (Object.keys(BOOKING_COPY) as BookingLocale[]).some((other) => BOOKING_COPY[other].credits.defaultName === named);
      return { ...person, ...base, what: unnamed ? BOOKING_COPY[locale].trouble.credits : named, open: "link", deadline: order.pay_by ?? null, payUrl: creditLinkUrl(order) };
    }
    if (order.status !== "created" && order.status !== "failed") return null;
    const bought = await db.select<{ id: string }>(`plan_orders?select=id&email=eq.${q(order.email)}&kind=eq.plan&status=eq.paid&created_at=gt.${q(order.created_at)}&limit=1`);
    if (bought.length > 0) return null;
    return { ...person, ...base, what: named, open: "plan", deadline: null, payUrl: `${env.siteUrl}/${locale}/services/#plans` };
  };

  /**
   * "Having trouble paying?" (docs/dashboard/SKILL.md → Insights → Payment
   * problems): an hour after the last failed try on a booking or plan order
   * that still isn't paid, one email to the client (Try again and WhatsApp,
   * in their language), one to the owners (and the team with booking emails)
   * and a notification. Once each, ever (`claim_payment_followups()`), and
   * only while it can still be paid. Never throws: the sweep goes on.
   */
  const sendPaymentFollowups = async (): Promise<number> => {
    let claimed: Followup[];
    try {
      claimed = await db.rpc<Followup[]>("claim_payment_followups", {});
    } catch (error) {
      console.error("payment follow-ups not claimed", error);
      return 0;
    }
    let sent = 0;
    let whatsapp: Promise<string> | undefined;
    for (const row of claimed) {
      const id = row.booking_id ?? row.plan_order_id ?? "";
      try {
        const found = await troubleOf(row);
        if (!found) {
          await db.rpc("mark_payment_followup", { p_booking: row.booking_id, p_order: row.plan_order_id, p_outcome: "skipped" });
          continue;
        }
        const trouble: PaymentTrouble = { ...found, whatsapp: (await (whatsapp ??= content.whatsapp().catch(() => ""))) || null };
        await send(trouble.email, paymentTroubleEmail(trouble, env.siteUrl), `pay-trouble-${id}`);
        // Insights → Payments, with this problem opened and highlighted (the last 90 days, so it's in the list).
        const page = `/dashboard/insights/?tab=payments&period=90d&problem=${encodeURIComponent(id)}`;
        const dashboardUrl = `${env.siteUrl}${page}`;
        await emailOwners((locale) => ownerPaymentTroubleEmail({ ...trouble, dashboardUrl }, locale, env.siteUrl), `owner-pay-trouble-${id}`);
        await push.toStaffMessage({
          title: fill(staffTroubleCopy.title, { name: trouble.name.split(" ")[0] || trouble.email }),
          body: fill(staffTroubleCopy.body, { what: trouble.what, last: BOOKING_COPY.en.trouble.categories[trouble.category] }),
          url: page,
          tag: `trouble-${id}`,
        });
        await db.rpc("mark_payment_followup", { p_booking: row.booking_id, p_order: row.plan_order_id, p_outcome: "emailed" });
        sent += 1;
      } catch (error) {
        console.error(`payment follow-up ${id} failed`, error);
      }
    }
    return sent;
  };

  /**
   * "Send reminder" on Insights → Payments (owners and the team): the
   * same "Having trouble paying?" email, now, while it can still be paid;
   * kept with when and who (`payment_reminders`). Refused with
   * `nothing_to_pay` once they've paid or booked since.
   */
  const remindPayment = async (target: { bookingId?: string; orderId?: string }, adminId: string): Promise<string> => {
    const [last] = await db.rpc<{ email: string; tries: number; last_category: PaymentTrouble["category"]; last_reason: string | null }[]>("payment_trouble_of", {
      p_booking: target.bookingId ?? null,
      p_order: target.orderId ?? null,
    });
    if (!last) throw new BookingProblem(404, "not_found", "No payment problem for this.");
    const found = await troubleOf({ booking_id: target.bookingId ?? null, plan_order_id: target.orderId ?? null, ...last });
    if (!found) throw new BookingProblem(409, "nothing_to_pay", "They've paid or booked since, or it can't be paid any more.");
    const trouble: PaymentTrouble = { ...found, whatsapp: (await content.whatsapp().catch(() => "")) || null };
    const id = target.bookingId ?? target.orderId ?? "";
    await send(trouble.email, paymentTroubleEmail(trouble, env.siteUrl), `pay-reminder-${id}-${now()}`);
    const saved = await db.insert<{ at: string }>("payment_reminders", {
      booking_id: target.bookingId ?? null,
      plan_order_id: target.orderId ?? null,
      kind: "email",
      by_user: adminId,
      by_name: await adminName(adminId),
    });
    return saved.at;
  };

  /** The sweep's subscription expiry emails: ending soon, an unused-credits nudge, or ended; each goes once. */
  const sendPlanNotices = async (): Promise<number> => {
    type NoticeRow = { id: string; email: string; contact_name: string; locale: string; snapshot: unknown; starts_at: string; ends_at: string; notice: "ending" | "nudge" | "ended"; credits_left: number };
    const due = await db.rpc<NoticeRow[]>("claim_subscription_notices", { p_limit: 20 });
    // Which are credit packs (their emails speak of sessions, with no renewing).
    const packs = due.length === 0 ? new Set<string>() : new Set((await db.select<{ id: string }>(`client_subscriptions?select=id&kind=eq.credits&id=in.(${due.map((row) => row.id).join(",")})`)).map((row) => row.id));
    let sent = 0;
    for (const row of due) {
      const plan = cleanSnapshot(row.snapshot);
      const name = plan ? planWordsIn(plan.name, row.locale) : "";
      try {
        await send(
          row.email,
          subscriptionNoticeEmail(
            { contact_name: row.contact_name, locale: row.locale, plan: name, ends_at: row.ends_at, credits_left: row.credits_left, notice: row.notice, kind: packs.has(row.id) ? "credits" : "plan" },
            env.siteUrl,
          ),
          `plan-${row.notice}-${row.id}`,
        );
        sent += 1;
      } catch (error) {
        console.error(`plan notice not sent for ${row.id}`, error);
        await db.rpc("release_subscription_notice", { p_id: row.id, p_notice: row.notice }).catch(() => undefined);
      }
    }
    return sent;
  };

  /** Saves where reading Google's changes got to (keeps the other settings). */
  const saveSync = (patch: Partial<CalendarSettingsRow>) => db.upsert("calendar_settings", { id: true, ...patch });

  /** Whether two flags say the same thing (the database may give the keys in another order). */
  const sameFlag = (a: CalendarFlag | null | undefined, b: CalendarFlag | null | undefined) =>
    (a ?? null) === (b ?? null) ||
    (a?.kind === "removed" && b?.kind === "removed") ||
    (a?.kind === "moved" && b?.kind === "moved" && Date.parse(a.startsAt) === Date.parse(b.startsAt) && Date.parse(a.endsAt) === Date.parse(b.endsAt));

  /**
   * Google's changed events against the sessions they belong to (still to
   * come): deleted there → "removed", at another time → "moved", back at the
   * session's time → no flag. Nothing changes by itself; the history notes it
   * and Siddhesh decides on the booking's page. Returns how many were newly flagged.
   */
  const flagChanges = async (events: readonly GoogleEvent[]): Promise<number> => {
    const byId = new Map(events.map((event) => [event.id, event]));
    const ids = [...byId.keys()];
    let flagged = 0;
    for (let index = 0; index < ids.length; index += 50) {
      const list = ids.slice(index, index + 50).map((id) => `"${id.replace(/["\\]/g, "")}"`).join(",");
      const sessions = await db.select<BookingRow>(`bookings?select=*&status=eq.confirmed&calendar_event_id=in.(${q(list)})`);
      for (const booking of sessions) {
        const event = byId.get(booking.calendar_event_id ?? "");
        if (!event || Date.parse(booking.ends_at) <= now()) continue;
        const block = blockOf(event);
        const flag: CalendarFlag | null = !block
          ? { kind: "removed" }
          : Date.parse(block.start) !== Date.parse(booking.starts_at) || Date.parse(block.end) !== Date.parse(booking.ends_at)
            ? { kind: "moved", startsAt: block.start, endsAt: block.end }
            : null;
        if (sameFlag(flag, booking.calendar_flag)) continue;
        await db.update(`bookings?id=eq.${q(booking.id)}`, { calendar_flag: flag });
        if (!flag) continue;
        flagged += 1;
        await noteOn(booking.id, flag.kind === "moved" ? "calendar_moved" : "calendar_removed", flag.kind === "moved" ? flag.startsAt : null);
      }
    }
    return flagged;
  };

  /** Reads the booking calendar's changes since last time (all of it the first time, or when Google asks to start over). */
  const syncCalendar = async (): Promise<number> => {
    if (!google.configured || !(await google.connected())) return 0;
    const settings = await calendarSettings();
    let changes: CalendarChanges;
    try {
      changes = await google.changes(settings.sync_token).catch((error: unknown) => {
        if (error instanceof SyncReset) return google.changes(null);
        throw error;
      });
    } catch (error) {
      console.error("Google Calendar changes not read", error);
      await saveSync({ sync_error: (error instanceof Error ? error.message : "Google Calendar couldn't be read.").slice(0, 300) });
      return 0;
    }
    const flagged = await flagChanges(changes.events);
    await saveSync({ sync_token: changes.nextSyncToken ?? settings.sync_token, synced_at: iso(now()), sync_error: null });
    return flagged;
  };

  /** Keeps the requests' grey events: adds missing ones (Google was down, or connected later) and removes ones left behind. */
  const syncRequestEvents = async () => {
    if (!google.configured || !(await google.connected())) return;
    const waiting = await db.select<BookingRow>(
      `bookings?select=*&status=eq.awaiting_approval&request_event_id=is.null&starts_at=gt.${q(iso(now()))}&order=starts_at.asc&limit=20`,
    );
    for (const booking of waiting) await addRequestEvent(booking);
    const left = await db.select<Pick<BookingRow, "id" | "request_event_id">>("bookings?select=id,request_event_id&status=neq.awaiting_approval&request_event_id=not.is.null&limit=20");
    for (const booking of left) await dropRequestEvent(booking);
  };

  /** What every email needs: the booking, the site's address and the consultations' live names. */
  const context = async (booking: BookingRow) => ({ booking, siteUrl: env.siteUrl, names: await content.serviceNames() });

  /** The session in the connected Google Calendar, with a Meet link (Google invites the client). */
  const meetEventFor = async (booking: BookingRow, start: number, end: number, requestId = booking.id) => {
    const client = booking.contact_email.toLowerCase();
    const others = (await calendarSettings().catch(() => null))?.also_invite ?? [];
    return google.createMeetEvent({
      requestId,
      summary: `${serviceName(booking.service_slug, bookingLocale(booking.locale), await content.serviceNames())} · ${booking.contact_name}`,
      description: [`Vidhilikhit · ${booking.reference}`, booking.contact_phone].filter(Boolean).join("\n"),
      start: iso(start),
      end: iso(end),
      attendees: [client, ...others.filter((email) => email !== client)],
      bookingId: booking.id,
    });
  };

  // ── Plans and credits (docs/subscriptions/SKILL.md) ──

  type SubscriptionRow = {
    id: string;
    email: string;
    contact_name: string;
    locale: string;
    plan_id: string | null;
    snapshot: unknown;
    starts_at: string;
    ends_at: string;
    status: "active" | "cancelled";
    source: "purchased" | "assigned";
    paid_by: "online" | "outside" | "free";
    amount_paise: number;
    note: string | null;
    created_at: string;
  };
  type LineRow = { subscription_id: string; line_id: string; services: unknown; credits: number; adjusted: number; waiting: number; used: number };
  type LiveSubscription = SubscriptionRow & { plan: PlanSnapshot | null; lines: LineBalance[] };

  /** A client's active subscriptions that haven't ended, soonest end first, with their credits now. */
  const subscriptionsOf = async (email: string): Promise<LiveSubscription[]> => {
    const rows = await db.select<SubscriptionRow>(
      `client_subscriptions?select=*&email=eq.${q(email.trim().toLowerCase())}&status=eq.active&ends_at=gt.${q(iso(now()))}&order=ends_at.asc`,
    );
    if (rows.length === 0) return [];
    const lines = await db.rpc<LineRow[]>("subscription_line_table", { p_ids: rows.map((row) => row.id) });
    return rows.map((row) => ({ ...row, plan: cleanSnapshot(row.snapshot), lines: lines.filter((line) => line.subscription_id === row.id).map(lineBalance) }));
  };

  const creditSources = (subscriptions: readonly LiveSubscription[]): CreditSource[] =>
    subscriptions.map((subscription) => ({ id: subscription.id, status: subscription.status, startsAt: subscription.starts_at, endsAt: subscription.ends_at, lines: subscription.lines }));

  /** The credit a booking uses (the subscription ending soonest that covers it then), or a refusal saying why there's none. */
  const creditFor = async (email: string, slug: string, startsAt: string) => {
    const subscriptions = await subscriptionsOf(email);
    const picked = pickCredit(creditSources(subscriptions), slug, startsAt);
    if ("reason" in picked) throw new BookingProblem(409, "no_credit", picked.reason);
    const subscription = subscriptions.find((item) => item.id === picked.choice.subscriptionId);
    if (!subscription) throw new BookingProblem(409, "no_credit", "no_plan");
    return { subscription, lineId: picked.choice.lineId };
  };

  /** Like `creditFor`, but `null` (not a throw) when the email has no credit covering this consultation then. */
  const tryCreditFor = async (email: string, slug: string, startsAt: string) => {
    try {
      return await creditFor(email, slug, startsAt);
    } catch (error) {
      if (error instanceof BookingProblem && error.code === "no_credit") return null;
      throw error;
    }
  };

  /**
   * Books a consultation with a plan credit: no payment, a request to Siddhesh,
   * the credit held by the database trigger (and given back if he declines or
   * it's cancelled). Shared by the no-login credit flow and the normal
   * checkout, which routes here on its own when the email has a covering credit.
   */
  const bookCredit = async (input: CreditBookingRequest, visitor: { id: string | null; email: string }): Promise<FreeRequestResponse> => {
    const service = await serviceOf(input.service);
    if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
    const email = visitor.email.trim().toLowerCase();
    const shared = sharedDetails(service, input.details, true);
    const credit = await creditFor(email, service.slug, input.startsAt);

    await db.rpc("expire_stale_holds");
    const rules = await loadRules();
    if (!isOpenSlot({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) }, input.startsAt)) {
      throw new BookingProblem(409, "slot_taken", "That time is no longer available.");
    }
    const start = Date.parse(input.startsAt);
    const plan = planWordsIn(credit.subscription.plan?.name, input.locale);
    let booking: BookingRow;
    try {
      booking = await db.insert<BookingRow>("bookings", {
        user_id: visitor.id,
        service_slug: service.slug,
        starts_at: iso(start),
        ends_at: iso(start + service.durationMinutes * MINUTE),
        gap_minutes: rules.gapMinutes,
        status: "awaiting_approval",
        hold_expires_at: null,
        confirm_by: confirmDeadline(iso(start), now(), bookingConfig),
        paid_by: "subscription",
        contact_name: input.contact.name.trim(),
        contact_email: email,
        contact_phone: input.contact.phone,
        locale: input.locale,
        details: shared.details,
        combo: shared.combo,
        questions: shared.questions,
        // No list price: the price adds up to what's paid (nothing), and the plan says how it's covered.
        amount_paise: 0,
        subscription_id: credit.subscription.id,
        subscription_line: credit.lineId,
        plan_label: plan || null,
        source: cleanSource(input.source),
        ...visitColumns(input),
      });
    } catch (error) {
      if (creditRefused(error)) throw new BookingProblem(409, "no_credit", "used_up");
      throw error;
    }
    await noteOn(booking.id, "plan_credit", plan || null);
    if (input.marketing) await marketing.subscribeFromBooking(booking.contact_email, booking.contact_name, booking.locale);

    const taken = Boolean(await confirmedIn(booking.id, start, Date.parse(booking.busy_until)));
    const ctx = await context(booking);
    await send(booking.contact_email, bookingReceivedEmail(ctx), `received-${booking.id}`);
    await emailOwners((locale) => ownerNewBookingEmail({ ...ctx, locale, taken }), `owner-new-${booking.id}`);
    await notifyStaff(booking, "request");
    await addRequestEvent(booking);
    return { ok: true, free: true, bookingId: booking.id, reference: booking.reference, amountPaise: 0 };
  };

  /** The database refused a credit (another booking took the last one a moment ago, or the plan just ended). */
  const creditRefused = (error: unknown) => error instanceof DbError && /plan_(used_up|not_active|not_yours|outside_dates|not_for_this)/.test(error.message);

  /** A waiting request's grey "Requested" event in Google Calendar (never throws; nothing when not connected). */
  const addRequestEvent = async (booking: BookingRow) => {
    if (!google.configured || booking.status !== "awaiting_approval" || booking.request_event_id) return;
    try {
      if (!(await google.connected())) return;
      const name = serviceName(booking.service_slug, "en", await content.serviceNames());
      const eventId = await google.createRequestEvent({
        bookingId: booking.id,
        summary: `Requested · ${name} · ${booking.contact_name}`,
        description: [
          `Vidhilikhit · ${booking.reference}`,
          "A request: this time isn't booked until it's confirmed in the dashboard.",
          `${env.siteUrl}/dashboard/booking/?id=${booking.id}`,
        ].join("\n"),
        start: booking.starts_at,
        end: booking.ends_at,
      });
      const [kept] = await db.update(`bookings?id=eq.${q(booking.id)}&status=eq.awaiting_approval&request_event_id=is.null`, { request_event_id: eventId });
      // It stopped waiting meanwhile (confirmed, declined): the event goes again.
      if (!kept) await google.deleteEvent(eventId, false).catch(() => undefined);
    } catch (error) {
      console.error("request event not added", error);
    }
  };

  /** Removes a request's grey event once it stops waiting (never throws). */
  const dropRequestEvent = async (booking: Pick<BookingRow, "id" | "request_event_id">) => {
    if (!booking.request_event_id) return;
    try {
      await google.deleteEvent(booking.request_event_id, false);
      await db.update(`bookings?id=eq.${q(booking.id)}&request_event_id=eq.${q(booking.request_event_id)}`, { request_event_id: null });
    } catch (error) {
      console.error("request event not removed", error);
    }
  };

  /** The calendar event with Meet for a session about to be confirmed, when Google is connected (never throws). */
  const calendarFor = async (booking: BookingRow, start: number, end: number): Promise<{ calendar: "added" | "not_connected" | "failed"; patch: Record<string, string | null> }> => {
    if (!google.configured || !(await google.status().catch(() => ({ connected: false }))).connected) return { calendar: "not_connected", patch: {} };
    try {
      const event = await meetEventFor(booking, start, end);
      return { calendar: "added", patch: { meet_url: event.meetUrl, calendar_event_id: event.eventId } };
    } catch (error) {
      console.error("calendar event failed", error);
      return { calendar: "failed", patch: {} };
    }
  };

  /**
   * The client paid a payment link Siddhesh sent. He chose the time already,
   * so the payment is charged and the session confirmed at once: the calendar
   * event with Meet, the client's confirmation, the team's "paid" email. Null
   * when it can't be (another session took the time meanwhile, or the charge
   * failed): it then waits as a request, for Siddhesh to confirm at another
   * time or decline, like any other.
   */
  const confirmPaidLink = async (booking: BookingRow, paymentId: string, offer: GatewayCharge | null = null): Promise<PublicBooking | null> => {
    const start = Date.parse(booking.starts_at);
    const end = Date.parse(booking.ends_at);
    if (await confirmedIn(booking.id, start, Date.parse(booking.busy_until))) return null;
    const payment = await paymentOf(booking.id);
    if (!payment) return null;
    if (payment.status !== "captured") {
      try {
        await gatewayOf(payment).capture(paymentId, payment.amount_paise);
      } catch (error) {
        console.error("capture failed", error);
        await noteChargeFailed(payment, error);
        return null;
      }
      await markReceived(payment);
    }
    const charged: PaymentRow = { ...payment, provider_payment_id: paymentId, status: "captured" };

    const { patch } = await calendarFor(booking, start, end);
    let moved: BookingRow | null;
    try {
      moved = await move(booking, ["held", "expired"], "confirmed", "paid_link", { note: paymentId, patch: { ...patch, ...(offer ? priceAfterGatewayOffer(booking, offer) : {}) } });
    } catch (error) {
      if (!(error instanceof DbError && error.code === OVERLAP)) throw error;
      // Another session was confirmed in this time a moment ago: the money goes back.
      console.error(`paid link raced for ${booking.id}; refunding`);
      if (typeof patch.calendar_event_id === "string") await google.deleteEvent(patch.calendar_event_id).catch(() => undefined);
      const declined = await move(booking, ["held", "expired"], "refund_pending", "time_taken");
      // If the gateway won't take the refund, it's owed by hand (the booking shows "Refund pending" until then).
      await refund(booking, charged, payment.amount_paise, "time_taken");
      if (declined) await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(declined)), refundPaise: payment.amount_paise }), `declined-${booking.id}`);
      return publicById(booking.id);
    }
    if (!moved) return publicById(booking.id);
    if (offer) await noteGatewayOffer(moved.id, offer);
    const ctx = await context(moved);
    await send(moved.contact_email, bookingConfirmedEmail(ctx), `confirmed-${moved.id}`);
    await emailOwners((locale) => ownerPaidEmail({ ...ctx, locale }), `owner-paid-${moved.id}`);
    await notifyClient(moved, "confirmed");
    await notifyStaff(moved, "paid");
    return toPublic(moved, await shownPaymentOf(moved.id));
  };

  /**
   * What a gateway's own offer did to a payment (a Cashfree offer, a bank's
   * instant discount at Razorpay): how much less than the order it charged,
   * and the offer as the gateway reported it. Null when it charged the
   * order's amount and named no offer. More than asked (a fee the client
   * paid) takes nothing off; a cashback offer is kept with nothing off.
   */
  const gatewayOfferOf = (payment: PaymentRow, charged: Charged): GatewayCharge | null => {
    const amount = charged.amountPaise;
    const offPaise = typeof amount === "number" && Number.isInteger(amount) && amount >= 100 && amount < payment.amount_paise ? payment.amount_paise - amount : 0;
    const offer = charged.offer ?? null;
    if (offPaise === 0 && !offer) return null;
    return {
      offPaise,
      label: (offer?.title || offer?.code || offer?.id)?.slice(0, 120) || null,
      details: {
        provider: payment.provider,
        id: offer?.id ?? null,
        code: offer?.code ?? null,
        title: offer?.title ?? null,
        description: offer?.description ?? null,
        type: offer?.type ?? null,
        discountPaise: offPaise,
        cashbackPaise: Math.max(offer?.cashbackPaise ?? 0, 0),
      },
    };
  };

  /** The booking's price and offer once a gateway's offer applied (move_booking records it with the payment). */
  const priceAfterGatewayOffer = (booking: BookingRow, offer: GatewayCharge) => ({
    ...(offer.offPaise > 0
      ? { amount_paise: Math.max(booking.amount_paise - offer.offPaise, 0), gateway_discount_paise: (booking.gateway_discount_paise ?? 0) + offer.offPaise }
      : {}),
    gateway_offer: offer.label,
    gateway_offer_details: offer.details,
  });

  /** "Paid less with an offer at the payment gateway: …", or a cashback offer's line, in the history. */
  const noteGatewayOffer = (bookingId: string, offer: GatewayCharge) => noteOn(bookingId, offer.offPaise > 0 ? "gateway_offer" : "gateway_cashback", offer.label);

  /**
   * The payment was recorded already without its gateway offer's name: the
   * offer as this report names it, with what it took off then (`order_paise`
   * less what was charged), on the payment and its booking.
   */
  const nameGatewayOffer = async (payment: PaymentRow, charged: Charged) => {
    const asked = { ...payment, amount_paise: payment.order_paise ?? payment.amount_paise };
    const offer = gatewayOfferOf(asked, { ...charged, amountPaise: payment.amount_paise });
    if (!offer) return;
    const named = { gateway_offer: offer.label, gateway_offer_details: offer.details };
    await db.update(`payments?id=eq.${q(payment.id)}&gateway_offer=is.null`, named);
    await db.update(`bookings?id=eq.${q(payment.booking_id)}&gateway_offer=is.null`, named);
  };

  const paymentByOrder = async (provider: string, orderId: string) =>
    (await db.select<PaymentRow>(`payments?select=*&provider=eq.${q(provider)}&provider_order_id=eq.${q(orderId)}`))[0] ?? null;

  /**
   * The client paid: the gateway holds the money, or (`captured`, a gateway
   * that can't hold) has charged it. From the payment window's result or the
   * webhook, whichever comes first; the second changes nothing (except to
   * name the gateway's offer when the first couldn't: Razorpay's webhook
   * names none, its payment window's result does). The request
   * waits for Siddhesh, even if he has since confirmed someone else at that
   * time (he can confirm it at another time); both sides get an email.
   */
  const recordAuthorization = async (
    provider: string,
    orderId: string,
    paymentId: string,
    method: string | null,
    captured = false,
    charged: Charged = {},
  ): Promise<PublicBooking | null> => {
    const payment = await paymentByOrder(provider, orderId);
    if (!payment) return null;
    const offer = gatewayOfferOf(payment, charged);
    // The payment window and the webhook both arrive: only the one that records the payment acts on it.
    const recorded = await db.update(`payments?id=eq.${payment.id}&status=in.(created,failed)`, {
      status: captured ? "captured" : "authorized",
      provider_payment_id: paymentId,
      method,
      authorized_at: iso(now()),
      ...(captured ? { captured_at: iso(now()) } : {}),
      // The gateway's own offer: kept as it reported it; when it took some off, what was paid is what's charged and refunded from now on.
      ...(offer ? { gateway_offer: offer.label, gateway_offer_details: offer.details } : {}),
      ...(offer && offer.offPaise > 0 ? { amount_paise: payment.amount_paise - offer.offPaise, order_paise: payment.amount_paise } : {}),
    });

    if (recorded.length === 0 && charged.offer && !payment.gateway_offer) await nameGatewayOffer(payment, charged);

    const booking = await bookingById(payment.booking_id);
    if (!booking) return null;
    const recordedOffer = recorded.length > 0 ? offer : null;
    if (booking.made_by && (booking.status === "held" || booking.status === "expired")) {
      if (recorded.length === 0) return publicById(booking.id);
      const confirmed = await confirmPaidLink(booking, paymentId, recordedOffer);
      if (confirmed) return confirmed;
    }
    if (booking.status === "held" || booking.status === "expired") {
      // Held until confirmed ("payment successful"), or charged at once by a gateway that can't hold ("payment received").
      const moved = await move(booking, ["held", "expired"], "awaiting_approval", captured ? "payment_received" : "payment_authorized", {
        note: paymentId,
        patch: { confirm_by: confirmDeadline(booking.starts_at, now(), bookingConfig), ...(recordedOffer ? priceAfterGatewayOffer(booking, recordedOffer) : {}) },
      });
      if (moved && recordedOffer) await noteGatewayOffer(moved.id, recordedOffer);
      if (moved) {
        const taken = Boolean(await confirmedIn(moved.id, Date.parse(moved.starts_at), Date.parse(moved.busy_until)));
        const ctx = await context(moved);
        const paid = captured ? "charged" : "held";
        await send(moved.contact_email, bookingReceivedEmail({ ...ctx, paid }), `received-${moved.id}`);
        await emailOwners((locale) => ownerNewBookingEmail({ ...ctx, locale, taken, paid }), `owner-new-${moved.id}`);
        await notifyStaff(moved, "request");
        await addRequestEvent(moved);
        return toPublic(moved, await shownPaymentOf(moved.id));
      }
    }
    return publicById(booking.id);
  };

  /**
   * Notes a failed payment attempt and the gateway's reason, with "Payment
   * failed" in the booking's history once per attempt (the webhook and the
   * client's payment check may both report it). The client can try again
   * while the time is held; a later success still counts.
   */
  const recordFailure = async (provider: string, orderId: string, paymentId: string, reason: string | null, details: { code?: string | null; source?: string | null; method?: string | null } = {}) => {
    const payment = await paymentByOrder(provider, orderId);
    // A try that failed after one went through doesn't count.
    if (!payment || (payment.status !== "created" && payment.status !== "failed")) return;
    const booking = await bookingById(payment.booking_id);
    if (booking) {
      await problems.note({ kind: "error", bookingId: booking.id, email: booking.contact_email, provider, attempt: paymentId, reason, ...details, amountPaise: payment.amount_paise });
    }
    if (payment.status === "failed" && payment.provider_payment_id === paymentId) return;
    const why = reason?.trim().slice(0, 300) || null;
    const noted = await db.update(`payments?id=eq.${payment.id}&status=in.(created,failed)`, {
      status: "failed",
      provider_payment_id: paymentId,
      failure_reason: why,
      failed_at: iso(now()),
    });
    if (noted.length > 0) await noteOn(payment.booking_id, "payment_failed", why);
  };

  /** How a booking's payment stands, for the client's payment check. */
  const paymentState = (booking: BookingRow, payment: PaymentRow | null): PaymentCheckResponse["state"] => {
    if (booking.paid_by !== "online") return "paid";
    if (payment && ["authorized", "captured", "refunded"].includes(payment.status)) return "paid";
    return payment?.status === "failed" ? "failed" : "pending";
  };

  // ── Buying a plan online (docs/subscriptions/SKILL.md → Buying a plan online) ──

  type PlanOrderRow = {
    id: string;
    plan_id: string | null;
    snapshot: PlanSnapshot;
    email: string;
    contact_name: string;
    contact_phone: string;
    locale: string;
    starts_at: string;
    ends_at: string;
    amount_paise: number;
    provider: string;
    provider_order_id: string;
    status: "created" | "paid" | "failed" | "cancelled";
    subscription_id: string | null;
    marketing: boolean;
    created_at: string;
    /** A payment link for credits (docs/subscriptions/SKILL.md → Credit packs → Payment link): 'credits', with a time to pay by. */
    kind?: "plan" | "credits";
    pay_by?: string | null;
    made_by?: string | null;
    made_by_name?: string | null;
    note?: string | null;
    checkout_url?: string | null;
    checkout_expires_at?: string | null;
  };

  /** A payment link's page, in the client's language. */
  const creditLinkUrl = (order: Pick<PlanOrderRow, "id" | "locale">) => `${env.siteUrl}/${bookingLocale(order.locale)}/plans/pay/?id=${order.id}`;
  /** The lines with the consultations' names, for emails. */
  const namedLines = (lines: PlanSnapshot["lines"], locale: BookingLocale, names: Awaited<ReturnType<typeof content.serviceNames>>) =>
    lines.map((line) => ({ credits: line.credits, services: line.services.map((slug) => serviceName(slug, locale, names)) }));
  /** Where a payment link stands. Unpaid past its time to pay by, it has expired (worked out here, so nothing sweeps it). */
  const creditLinkState = (order: PlanOrderRow): CreditLinkResponse["state"] => {
    if (order.status === "paid") return "paid";
    if (order.status === "cancelled") return "cancelled";
    if (Date.parse(order.pay_by ?? "") <= now()) return "expired";
    return order.status === "failed" ? "failed" : "waiting";
  };
  const creditLinkOf = async (id: string): Promise<PlanOrderRow> => {
    const [order] = UUID.test(id) ? await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(id)}&kind=eq.credits`) : [];
    if (!order?.pay_by) throw new BookingProblem(404, "not_found", "No such payment link.");
    return order;
  };

  // A purchase starts today, unless the buyer still runs this same plan: then it's a renewal, starting the day after that one ends (so nothing is lost).
  const planStartEnd = async (email: string, planId: string, validity: PlanSnapshot["validity"]) => {
    const [running] = await db.select<{ ends_at: string }>(
      `client_subscriptions?select=ends_at&email=eq.${q(email)}&plan_id=eq.${q(planId)}&status=eq.active&ends_at=gt.${q(iso(now()))}&order=ends_at.desc&limit=1`,
    );
    const startDate = running ? istDate(Date.parse(running.ends_at)) : istDate(now());
    return { startsAt: istMidnight(startDate), endsAt: planEndsAt(startDate, validity) };
  };

  const planOrderState = (order: PlanOrderRow): Omit<PlanOrderStatusResponse, "ok"> => ({
    state: order.status === "paid" ? "paid" : order.status === "failed" ? "failed" : "pending",
    plan: planWordsIn(order.snapshot.name, bookingLocale(order.locale)),
    email: order.email,
  });

  /**
   * A paid payment link becomes the client's credit pack (given by whoever
   * made the link, paid online), recorded as `granted`; the client gets their
   * credits email and the owners hear it was paid.
   */
  const creditsFromLink = async (order: PlanOrderRow) => {
    const locale = bookingLocale(order.locale);
    const subscription = await db.insert<SubscriptionRow>("client_subscriptions", {
      email: order.email,
      contact_name: order.contact_name,
      locale,
      plan_id: null,
      kind: "credits",
      snapshot: order.snapshot,
      starts_at: order.starts_at,
      ends_at: order.ends_at,
      status: "active",
      source: "assigned",
      paid_by: "online",
      amount_paise: order.amount_paise,
      assigned_by: order.made_by ?? null,
      note: order.note ?? null,
    });
    await db.update(`plan_orders?id=eq.${q(order.id)}`, { subscription_id: subscription.id });
    await db.insert("subscription_events", { subscription_id: subscription.id, kind: "granted", note: order.note ?? null, by_user: order.made_by ?? null, by_name: order.made_by_name ?? null });
    const names = await content.serviceNames();
    await send(order.email, creditsEmail({ ...subscription, plan: planWordsIn(order.snapshot.name, locale), lines: namedLines(order.snapshot.lines, locale, names) }, env.siteUrl), `credits-${subscription.id}`);
    const total = order.snapshot.lines.reduce((sum, line) => sum + line.credits, 0);
    await emailOwners(
      (owner) =>
        ownerCreditsPaidEmail(
          { locale: owner, contact_name: order.contact_name, email: order.email, plan: planWordsIn(order.snapshot.name, owner), amount_paise: order.amount_paise, subscription_id: subscription.id, total },
          env.siteUrl,
        ),
      `owner-credits-paid-${subscription.id}`,
    );
  };

  // A paid plan order becomes a subscription (source 'purchased', paid_by 'online'), once. Captures first for a gateway that holds (a plan is a direct sale). Returns whether it acted.
  const finalizePlanOrder = async (provider: string, orderId: string, paymentId: string, captured: boolean): Promise<boolean> => {
    // Claim it so only one of (the payment window, the webhook) acts on it.
    // Any unpaid order: money that went through counts even when an earlier attempt failed or Siddhesh cancelled the link meanwhile.
    const [order] = await db.update<PlanOrderRow>(
      `plan_orders?provider=eq.${q(provider)}&provider_order_id=eq.${q(orderId)}&status=in.(created,failed,cancelled)`,
      { status: "paid", provider_payment_id: paymentId },
    );
    if (!order) return false;
    if (!captured) {
      try {
        const gateway = gatewayById(provider);
        if (gateway?.canHold) await gateway.capture(paymentId, order.amount_paise);
      } catch (error) {
        console.error("plan capture failed", error);
        // Hand it back so the webhook (or the client's check) can try again.
        await db.update(`plan_orders?id=eq.${q(order.id)}`, { status: "created", provider_payment_id: null });
        return false;
      }
    }
    const locale = bookingLocale(order.locale);
    if (order.kind === "credits") {
      await creditsFromLink(order);
      return true;
    }
    const subscription = await db.insert<SubscriptionRow>("client_subscriptions", {
      email: order.email,
      contact_name: order.contact_name,
      locale,
      plan_id: order.plan_id,
      snapshot: order.snapshot,
      starts_at: order.starts_at,
      ends_at: order.ends_at,
      status: "active",
      source: "purchased",
      paid_by: "online",
      amount_paise: order.amount_paise,
      note: null,
    });
    await db.update(`plan_orders?id=eq.${q(order.id)}`, { subscription_id: subscription.id });
    await db.insert("subscription_events", { subscription_id: subscription.id, kind: "granted", note: null, by_user: null, by_name: null });
    if (order.marketing) await marketing.subscribeFromBooking(order.email, order.contact_name, locale);
    const names = await content.serviceNames();
    await send(
      order.email,
      subscriptionEmail(
        {
          ...subscription,
          plan: planWordsIn(order.snapshot.name, locale),
          lines: order.snapshot.lines.map((line) => ({ credits: line.credits, services: line.services.map((slug) => serviceName(slug, locale, names)) })),
        },
        env.siteUrl,
      ),
      `plan-${subscription.id}`,
    );
    return true;
  };

  return {
    /**
     * Whether bookings can be read and changed (the database's secret key).
     * Everything but taking a new online payment works with it: the team's
     * bookings made by hand, confirming, the status page and the sweep.
     */
    ready: Boolean(env.supabaseUrl && env.supabaseSecretKey),

    /** Whether clients can book and pay online: a known `PAYMENT_PROVIDER` and a gateway's keys set. */
    payable: onlinePayments,

    /** How clients book, as published (Settings → How clients book): WhatsApp turns new online bookings off. */
    bookingMode: content.bookingMode,

    paymentGateways,

    paymentsHealth,

    /** An owner chooses the gateway new orders use (only one whose keys are set). Orders made before keep theirs. */
    choosePaymentGateway: async (id: string, email: string): Promise<Omit<PaymentGatewaysResponse, "ok">> => {
      const gateway = gatewayById(id);
      if (!gateway) throw new BookingProblem(400, "bad_request", "No such payment gateway.");
      if (!gateway.configured) throw new BookingProblem(409, "not_configured", "This gateway's keys aren't set on the backend yet.");
      const before = (await chosenGateway()).gateway.id;
      await db.upsert("payment_settings", { id: true, provider: gateway.id, changed_by: email.slice(0, 254), changed_at: iso(now()) });
      // The website names the gateway in its footer: rebuild it (published content only, as Publish does) so it names the new one.
      if (before !== gateway.id && env.deployHookUrl) {
        await fetcher(env.deployHookUrl, { method: "POST" })
          .then((response) => (response.ok ? undefined : console.error(`deploy hook after a gateway change answered ${response.status}`)))
          .catch((error: unknown) => console.error("deploy hook after a gateway change failed", error));
      }
      return paymentGateways();
    },

    /** The app's notifications (the subscribe routes). */
    push,
    marketing,

    /** A gateway by id (the webhook route), or null when the backend doesn't know it. */
    gatewayById,

    /** The gateway a payment was made with (checking the payment window's result). */
    gatewayOf,

    google,

    /** Open start times for a consultation, from today to the end of the booking window. */
    availability: async (slug: string): Promise<AvailabilityDay[]> => {
      const service = await serviceOf(slug);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const rules = await loadRules();
      return openSlots({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) });
    },

    /** The form the booking page asks besides its built-in one, as published now: a combo's own, or a single consultation's extra questions (empty for none). */
    liveForm: async (slug: string) => {
      const service = await serviceOf(slug);
      return service ? (service.combo?.form ?? service.questions ?? []) : null;
    },

    /** Records the request and creates the gateway's order the client pays against (the time stays open to others). */
    /**
     * A consultation's price for a client: the best offer running for them
     * (with their email: new-client, Loyal, tag and hand-picked ones too)
     * and their code's status. What the booking page shows, and what the
     * order is then made for.
     */
    quote: async (input: QuoteRequest): Promise<Omit<QuoteResponse, "ok">> => {
      const service = await serviceOf(input.service);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const quote = (await offers.quote({ slug: service.slug, pricePaise: service.priceInr * 100, combo: Boolean(service.combo), email: input.email, code: input.code })).quote;
      // A plan credit covers it: nothing to pay. Only when there's still something to pay (an offer hasn't already made it free), and the time falls in the plan's window.
      if (quote.payPaise > 0 && input.email && input.startsAt) {
        const credit = await tryCreditFor(input.email, service.slug, input.startsAt);
        if (credit) return { ...quote, payPaise: 0, credit: { plan: planWordsIn(credit.subscription.plan?.name, bookingLocale(credit.subscription.locale)) } };
      }
      // The gateway the order would be paid with, for the pay step to name.
      if (quote.payPaise > 0 && onlinePayments) {
        const { gateway } = await chosenGateway();
        if (gateway.configured) return { ...quote, gateway: gateway.id };
      }
      return quote;
    },

    /** The sales running now for everyone (and codes in the banner), with each consultation's price with them. */
    liveOffers: async () => offers.live((await content.services()).filter((service) => !service.hidden)),

    /**
     * The plans shown on the website (docs/subscriptions/SKILL.md → Public
     * plans): only ones Siddhesh marked "On the website" that are active and
     * not archived, in his order, with each plan's Worth at today's prices.
     * Public - no payment is involved; clients enquire on WhatsApp.
     */
    publicPlans: async (): Promise<PublicPlan[]> => {
      const rows = await db.select<{ id: string; name: unknown; description: unknown; ribbon: unknown; price_paise: number; worth_paise: number | null; validity_count: number; validity_unit: string; lines: unknown }>(
        "subscription_plans?select=id,name,description,ribbon,price_paise,worth_paise,validity_count,validity_unit,lines&shown=eq.true&active=eq.true&archived_at=is.null&order=position.asc,created_at.asc",
      );
      const prices = new Map((await content.services()).map((service) => [service.slug, service.priceInr * 100]));
      const sales = await offers.planSales(rows.map((row) => ({ id: row.id, pricePaise: row.price_paise })));
      const plans: PublicPlan[] = [];
      for (const row of rows) {
        const name = cleanPlanWords(row.name, PLAN_LIMITS.name);
        const validity = cleanValidity({ count: row.validity_count, unit: row.validity_unit });
        const lines = cleanPlanLines(row.lines);
        if (!name || !validity || lines.length === 0) continue;
        plans.push({
          id: row.id,
          name,
          description: cleanPlanWords(row.description, PLAN_LIMITS.description),
          ribbon: cleanPlanWords(row.ribbon, PLAN_LIMITS.ribbon),
          pricePaise: row.price_paise,
          worthPaise: planWorth(row.worth_paise, lines, prices),
          validity,
          lines,
          offer: sales[row.id] ?? null,
        });
      }
      return plans;
    },

    /**
     * A request for a time, priced by the backend (the best offer for the
     * client; refused with `price_changed` when that's no longer what they
     * were shown). Paid: the time is held while they pay the gateway's
     * order. Free (an offer took it all): no payment, the request goes to
     * Siddhesh at once, one waiting free request per email.
     */
    createOrder: async (input: CreateOrderRequest, userId: string | null): Promise<CreateOrderResponse | FreeRequestResponse> => {
      const service = await serviceOf(input.service);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const email = input.contact.email.trim().toLowerCase();
      const { quote, applied } = await offers.quote({ slug: service.slug, pricePaise: service.priceInr * 100, combo: Boolean(service.combo), email, code: input.code });
      // A plan credit covers it (and no offer already made it free): book free with the credit instead of charging.
      const credit = quote.payPaise > 0 ? await tryCreditFor(email, service.slug, input.startsAt) : null;
      const payPaise = credit ? 0 : quote.payPaise;
      if (input.expectPaise !== undefined && input.expectPaise !== payPaise) {
        throw new BookingProblem(409, "price_changed", "The price changed. Please check it before paying.");
      }
      if (credit) {
        return bookCredit(
          { service: input.service, startsAt: input.startsAt, locale: input.locale, details: input.details, marketing: input.marketing, contact: { name: input.contact.name, phone: input.contact.phone } },
          { id: userId, email },
        );
      }
      const free = quote.payPaise === 0;
      const { gateway } = await chosenGateway();
      if (!free && !gateway.configured) throw new BookingProblem(503, "not_configured", "Online booking isn't set up yet.");
      const shared = sharedDetails(service, input.details, true);
      if (free && (await db.select<{ id: string }>(`bookings?select=id&contact_email=eq.${q(email)}&paid_by=eq.free&made_by=is.null&status=eq.awaiting_approval&limit=1`)).length > 0) {
        throw new BookingProblem(409, "free_waiting", "A free request of yours is already waiting for Siddhesh.");
      }

      await db.rpc("expire_stale_holds");
      const rules = await loadRules();
      if (!isOpenSlot({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) }, input.startsAt)) {
        throw new BookingProblem(409, "slot_taken", "That time is no longer available.");
      }

      const start = Date.parse(input.startsAt);
      const amountPaise = quote.payPaise;
      let booking: BookingRow;
      try {
        booking = await db.insert<BookingRow>("bookings", {
          user_id: userId,
          service_slug: service.slug,
          starts_at: iso(start),
          ends_at: iso(start + service.durationMinutes * MINUTE),
          gap_minutes: rules.gapMinutes,
          status: free ? "awaiting_approval" : "held",
          hold_expires_at: free ? null : iso(now() + rules.holdMinutes * MINUTE),
          ...(free ? { confirm_by: confirmDeadline(iso(start), now(), bookingConfig), paid_by: "free" } : {}),
          contact_name: input.contact.name.trim(),
          contact_email: email,
          contact_phone: input.contact.phone,
          locale: input.locale,
          details: shared.details,
          combo: shared.combo,
          questions: shared.questions,
          list_price_paise: quote.pricePaise,
          offer_id: applied?.id ?? null,
          offer_label: applied?.label ?? null,
          offer_discount_paise: quote.discountPaise,
          offer_details: applied?.details ?? null,
          amount_paise: amountPaise,
          source: cleanSource(input.source),
          ...visitColumns(input),
        });
      } catch (error) {
        // The offer ran out (or ended) a moment ago: the client sees the new price first.
        if (error instanceof DbError && /offer_(used_up|already_used|not_live)/.test(error.message)) {
          throw new BookingProblem(409, "price_changed", "That offer just ran out. Please check the new price.");
        }
        throw error;
      }
      if (applied) await noteOn(booking.id, "offer_applied", applied.label);
      if (input.marketing) await marketing.subscribeFromBooking(booking.contact_email, booking.contact_name, booking.locale);

      if (free) {
        const taken = Boolean(await confirmedIn(booking.id, start, Date.parse(booking.busy_until)));
        const ctx = await context(booking);
        await send(booking.contact_email, bookingReceivedEmail(ctx), `received-${booking.id}`);
        await emailOwners((locale) => ownerNewBookingEmail({ ...ctx, locale, taken }), `owner-new-${booking.id}`);
        await notifyStaff(booking, "request");
        await addRequestEvent(booking);
        return { ok: true, free: true, bookingId: booking.id, reference: booking.reference, amountPaise: 0 };
      }

      let orderId: string;
      let page: CheckoutPage | undefined;
      try {
        ({ orderId, page } = await gateway.createOrder({
          amountPaise,
          receipt: booking.reference,
          notes: { booking_id: booking.id, reference: booking.reference, service: service.slug },
          holdForMinutes: rules.captureWindowMinutes,
          payBy: booking.hold_expires_at ?? iso(now() + rules.holdMinutes * MINUTE),
          customer: customerOf(booking),
          returnUrl: statusPageOf(booking),
        }));
      } catch (error) {
        console.error(`${gateway.id} order failed`, error);
        await move(booking, ["held"], "expired", "order_failed", { note: error instanceof Error ? error.message.slice(0, 400) : undefined });
        await problems.note({ kind: "not_opened", bookingId: booking.id, email: booking.contact_email, provider: gateway.id, attempt: `order-${booking.id}`, reason: errorWords(error), amountPaise });
        throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
      }
      await db.insert("payments", { booking_id: booking.id, provider: gateway.id, provider_order_id: orderId, amount_paise: amountPaise, status: "created", ...pageColumns(page) });

      return {
        ok: true,
        bookingId: booking.id,
        reference: booking.reference,
        checkout: await gateway.checkout(orderId, page),
        amountPaise,
        currency: "INR",
        holdExpiresAt: booking.hold_expires_at ?? iso(now()),
      };
    },

    /**
     * Open times for booking with a plan's credit (signed in, docs/subscriptions/SKILL.md):
     * the consultation's open times while a plan of theirs that covers it, with a
     * credit left, runs (from its start to its end), the form besides the
     * built-in one, and those plans. Works whatever the booking mode (no
     * payment is involved). `no_credit` when none covers it.
     */
    creditAvailability: async (slug: string, email: string): Promise<Omit<CreditAvailabilityResponse, "ok">> => {
      const service = await serviceOf(slug);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const subscriptions = await subscriptionsOf(email);
      const sources = creditSources(subscriptions);
      const end = creditWindowEnd(sources, slug, now());
      if (end === null) {
        const picked = pickCredit(sources, slug, iso(now()));
        throw new BookingProblem(409, "no_credit", "reason" in picked ? picked.reason : "no_plan");
      }
      const covering = subscriptions.filter((item) => item.lines.some((line) => line.services.includes(slug) && line.left > 0));
      const from = Math.min(...covering.map((item) => Date.parse(item.starts_at)));
      const rules = await loadRules();
      const days = openSlots({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) }).map((day) => ({
        ...day,
        slots: day.slots.filter((slot) => Date.parse(slot) >= from && Date.parse(slot) < end),
      }));
      return {
        service: slug,
        days,
        form: service.combo?.form ?? service.questions ?? [],
        asks: service.combo ? null : service.asks,
        plans: covering.map((item) => ({
          subscriptionId: item.id,
          name: planWordsIn(item.plan?.name, item.locale),
          startsAt: item.starts_at,
          endsAt: item.ends_at,
          left: item.lines.filter((line) => line.services.includes(slug)).reduce((sum, line) => sum + line.left, 0),
        })),
      };
    },

    /**
     * A booking paid with a plan's credit (signed in; the email is the
     * account's): like a free request, it goes to Siddhesh to confirm, with
     * no payment. The credit is the plan's ending soonest that covers it at
     * that time (`pickCredit`); the database checks it again and locks the
     * plan (`check_subscription_credit()`). Works whatever the booking mode.
     */
    bookWithCredit: (input: CreditBookingRequest, visitor: { id: string | null; email: string }): Promise<FreeRequestResponse> => bookCredit(input, visitor),

    /**
     * An owner gives a client a plan (docs/subscriptions/SKILL.md → Assigning):
     * the plan as it is now, with this client's own start, last day and
     * credits per line if changed, paid to him directly (the amount) or
     * complimentary; recorded with who assigned it and their note, and the
     * client emailed their plan when `notify`. It's theirs at once: their
     * account page shows it and their bookings can use it.
     */
    assignSubscription: async (input: AssignSubscriptionRequest, adminId: string): Promise<string> => {
      const [plan] = await db.select<{ id: string; name: unknown; description: unknown; ribbon: unknown; lines: unknown; validity_count: number; validity_unit: string; active: boolean; archived_at: string | null }>(
        `subscription_plans?select=*&id=eq.${q(input.planId)}`,
      );
      if (!plan || plan.archived_at || !plan.active) throw new BookingProblem(404, "unknown_plan", "No such plan, or it's switched off.");
      const name = cleanPlanWords(plan.name, PLAN_LIMITS.name);
      const validity = cleanValidity({ count: plan.validity_count, unit: plan.validity_unit });
      const lines = cleanPlanLines(plan.lines).map((line) => {
        const own = input.credits?.find((item: { lineId: string; credits: number }) => item.lineId === line.id);
        return own ? { ...line, credits: own.credits } : line;
      });
      if (!name || !validity || lines.length === 0) throw new BookingProblem(409, "unknown_plan", "This plan isn't complete.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || (input.lastDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(input.lastDate))) {
        throw new BookingProblem(400, "bad_dates", "Check the dates.");
      }
      const startsAt = istMidnight(input.startDate);
      const endsAt = input.lastDate ? istMidnight(input.lastDate) + 86_400_000 : planEndsAt(input.startDate, validity);
      if (!(endsAt > startsAt) || endsAt <= now()) throw new BookingProblem(400, "bad_dates", "The last day must be after the first, and not in the past.");

      const email = input.email.trim().toLowerCase();
      // One running plan of a kind at a time: block a second of the same plan whose window overlaps an active one.
      // A renewal (starting the day after the current one ends) doesn't overlap, so it's still allowed.
      const [clash] = await db.select<{ id: string }>(
        `client_subscriptions?select=id&email=eq.${q(email)}&plan_id=eq.${q(plan.id)}&status=eq.active&starts_at=lt.${q(iso(endsAt))}&ends_at=gt.${q(iso(startsAt))}&limit=1`,
      );
      if (clash) {
        throw new BookingProblem(409, "plan_already_active", "This client already has this plan running for these dates. Renew it to start after the current one ends, or pick a different plan.");
      }
      const [latest] = await db.select<{ contact_name: string; locale: string }>(`bookings?select=contact_name,locale&contact_email=eq.${q(email)}&order=created_at.desc&limit=1`);
      const locale = input.locale ?? bookingLocale(latest?.locale);
      const snapshot: PlanSnapshot = { name, lines, validity };
      const description = cleanPlanWords(plan.description, PLAN_LIMITS.description);
      if (description) snapshot.description = description;
      const ribbon = cleanPlanWords(plan.ribbon, PLAN_LIMITS.ribbon);
      if (ribbon) snapshot.ribbon = ribbon;
      const note = input.note?.trim().slice(0, 500) || null;
      const subscription = await db.insert<SubscriptionRow>("client_subscriptions", {
        email,
        contact_name: (input.name?.trim() || latest?.contact_name || "").slice(0, 80),
        locale,
        plan_id: plan.id,
        snapshot,
        starts_at: iso(startsAt),
        ends_at: iso(endsAt),
        status: "active",
        source: "assigned",
        paid_by: input.payment.kind === "outside" ? "outside" : "free",
        amount_paise: input.payment.kind === "outside" ? input.payment.amountPaise : 0,
        // Paid directly: how, and its reference (for invoices), when given.
        ...(input.payment.kind === "outside" ? { paid_via: input.payment.method ?? null, paid_reference: cleanReference(input.payment.reference) } : {}),
        assigned_by: adminId,
        note,
      });
      await db.insert("subscription_events", {
        subscription_id: subscription.id,
        kind: "granted",
        note,
        by_user: adminId,
        by_name: await adminName(adminId),
      });
      await saveClient({ email, name: subscription.contact_name, locale }, adminId);
      if (input.notify) {
        const names = await content.serviceNames();
        await send(
          email,
          subscriptionEmail(
            {
              ...subscription,
              plan: planWordsIn(name, locale),
              lines: lines.map((line) => ({ credits: line.credits, services: line.services.map((slug) => serviceName(slug, locale, names)) })),
            },
            env.siteUrl,
          ),
          `plan-${subscription.id}`,
        );
      }
      return subscription.id;
    },

    /**
     * Credits given without a plan (a credit pack, docs/subscriptions/SKILL.md
     * → Credit packs): a client's subscription with no plan behind it, holding
     * the lines Siddhesh chose (one consultation, or a pool), usable from the
     * first to the last day he set (a last day is required). Named by his
     * label, else "Session credits" in each language. Owners give them paid
     * directly or complimentary; the team, complimentary only. Recorded as
     * `granted`, the client saved as a client, and emailed when `notify`.
     */
    giveCredits: async (input: GiveCreditsRequest, adminId: string, owner: boolean): Promise<Omit<GiveCreditsResponse, "ok">> => {
      if (!owner && input.payment.kind !== "free") throw new BookingProblem(403, "owner_only", "Only an owner can record a payment.");
      const link = input.payment.kind === "link" ? input.payment : null;
      const gateway = link ? (await chosenGateway()).gateway : null;
      if (link) {
        if (!onlinePayments || !gateway?.configured) throw new BookingProblem(503, "not_configured", "Online payments aren't set up yet.");
        // Links already sent stay payable until their time; only new ones stop.
        if ((await content.bookingMode()) === "whatsapp") throw new BookingProblem(409, "online_off", "Clients book on WhatsApp now, so payment links are off.");
        if (!(link.amountPaise >= 100)) throw new BookingProblem(400, "bad_amount", "A payment link needs an amount of at least ₹1.");
      }
      const known = new Set((await content.services()).map((service) => service.slug));
      const lines = cleanPlanLines(input.lines, known);
      if (lines.length === 0 || lines.length !== input.lines.length) throw new BookingProblem(400, "bad_lines", "Choose the consultations and how many credits.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(input.lastDate)) throw new BookingProblem(400, "bad_dates", "Check the dates.");
      const startsAt = istMidnight(input.startDate);
      const endsAt = istMidnight(input.lastDate) + DAY;
      const days = Math.round((endsAt - startsAt) / DAY);
      if (!(endsAt > startsAt) || endsAt <= now() || days > PLAN_LIMITS.maxDays) {
        throw new BookingProblem(400, "bad_dates", `The last day must be on or after the first, not in the past, and within ${PLAN_LIMITS.maxDays} days.`);
      }
      const payBy = link ? Date.parse(link.payBy) : 0;
      // A link: at least an hour to pay (a few minutes' grace for the form), at most 7 days, and before the last day.
      if (link && (!(payBy >= now() + 55 * MINUTE) || payBy > now() + 7 * DAY + 5 * MINUTE || payBy > endsAt)) {
        throw new BookingProblem(400, "bad_deadline", "The time to pay by must be 1 hour to 7 days away, and before the last day.");
      }
      const email = input.email.trim().toLowerCase();
      const [latest] = await db.select<{ contact_name: string; contact_phone: string; locale: string }>(
        `bookings?select=contact_name,contact_phone,locale&contact_email=eq.${q(email)}&order=created_at.desc&limit=1`,
      );
      const [record] = (await db.select<{ full_name: string; phone: string; locale: string }>(`profiles?select=full_name,phone,locale&email=eq.${q(email)}`)).map((row) => ({
        name: row.full_name,
        phone: row.phone,
        locale: row.locale,
      }));
      const locale = input.locale ?? bookingLocale(latest?.locale ?? record?.locale);
      const label = input.label?.trim().slice(0, PLAN_LIMITS.name);
      const name: PlanWords = label ? { en: label } : { en: BOOKING_COPY.en.credits.defaultName, hi: BOOKING_COPY.hi.credits.defaultName, mr: BOOKING_COPY.mr.credits.defaultName };
      const snapshot: PlanSnapshot = { name, lines, validity: { count: days, unit: "days" } };
      const note = input.note?.trim().slice(0, 500) || null;
      const contactName = (input.name?.trim() || latest?.contact_name || record?.name || "").slice(0, 80);
      if (link && gateway) {
        const id = crypto.randomUUID();
        const order = { id, locale };
        const phone = latest?.contact_phone || record?.phone || "";
        let made: { orderId: string; page?: CheckoutPage };
        try {
          made = await gateway.createOrder({
            amountPaise: link.amountPaise,
            receipt: `credits-${id.slice(0, 30)}`,
            notes: { kind: "credits", email },
            holdForMinutes: 20,
            payBy: iso(payBy),
            customer: { name: contactName || email, email, phone },
            returnUrl: creditLinkUrl(order),
          });
        } catch (error) {
          console.error(`${gateway.id} credits link order failed`, error);
          throw new BookingProblem(502, "payment_unavailable", "The payment link couldn't be made. Please try again.");
        }
        const row = await db.insert<PlanOrderRow>("plan_orders", {
          id,
          kind: "credits",
          plan_id: null,
          snapshot,
          email,
          contact_name: contactName,
          contact_phone: phone,
          locale,
          starts_at: iso(startsAt),
          ends_at: iso(endsAt),
          amount_paise: link.amountPaise,
          provider: gateway.id,
          provider_order_id: made.orderId,
          status: "created",
          pay_by: iso(payBy),
          made_by: adminId,
          made_by_name: await adminName(adminId),
          note,
          ...(made.page ? { checkout_url: made.page.url, checkout_expires_at: made.page.expiresAt } : {}),
        });
        await saveClient({ email, name: contactName, locale }, adminId);
        if (input.notify) {
          const names = await content.serviceNames();
          await send(
            email,
            creditsLinkEmail(
              { ...row, source: "assigned", paid_by: "online", plan: planWordsIn(name, locale), lines: namedLines(lines, locale, names), pay_by: iso(payBy) },
              creditLinkUrl(row),
              env.siteUrl,
            ),
            `credits-link-${id}`,
          );
        }
        return { subscriptionId: null, link: { id, url: creditLinkUrl(row) } };
      }
      const subscription = await db.insert<SubscriptionRow>("client_subscriptions", {
        email,
        contact_name: contactName,
        locale,
        plan_id: null,
        kind: "credits",
        snapshot,
        starts_at: iso(startsAt),
        ends_at: iso(endsAt),
        status: "active",
        source: "assigned",
        paid_by: input.payment.kind,
        amount_paise: input.payment.kind === "outside" ? input.payment.amountPaise : 0,
        ...(input.payment.kind === "outside" ? { paid_via: input.payment.method ?? null, paid_reference: cleanReference(input.payment.reference) } : {}),
        assigned_by: adminId,
        note,
      });
      await db.insert("subscription_events", { subscription_id: subscription.id, kind: "granted", note, by_user: adminId, by_name: await adminName(adminId) });
      await saveClient({ email, name: subscription.contact_name, locale }, adminId);
      if (input.notify) {
        const names = await content.serviceNames();
        await send(
          email,
          creditsEmail(
            {
              ...subscription,
              plan: planWordsIn(name, locale),
              lines: lines.map((line) => ({ credits: line.credits, services: line.services.map((slug) => serviceName(slug, locale, names)) })),
            },
            env.siteUrl,
          ),
          `credits-${subscription.id}`,
        );
      }
      return { subscriptionId: subscription.id, link: null };
    },

    /**
     * A payment link for credits, for its public page. `check`: the client is
     * back from paying, so ask the gateway too when neither the payment window
     * nor the webhook has said it was paid yet (the credits are given here then).
     */
    creditLink: async (id: string, check = false): Promise<Omit<CreditLinkResponse, "ok">> => {
      let order = await creditLinkOf(id);
      if (check && order.status !== "paid") {
        const gateway = gatewayById(order.provider);
        const tried = gateway ? await gateway.attempts(order.provider_order_id).catch(() => []) : [];
        await problems.noteAttempts(tried, { orderId: order.id, email: order.email, provider: order.provider, amountPaise: order.amount_paise });
        const paid = tried.find((attempt) => attempt.status === "captured" || attempt.status === "authorized");
        if (paid && (await finalizePlanOrder(order.provider, order.provider_order_id, paid.id, paid.status === "captured"))) order = await creditLinkOf(id);
      }
      const locale = bookingLocale(order.locale);
      const plan = planWordsIn(order.snapshot.name, locale);
      return {
        state: creditLinkState(order),
        label: (Object.keys(BOOKING_COPY) as BookingLocale[]).some((other) => BOOKING_COPY[other].credits.defaultName === plan) ? null : plan,
        contactName: order.contact_name,
        email: order.email,
        locale,
        lines: order.snapshot.lines.map((line) => ({ credits: line.credits, services: line.services })),
        startsAt: order.starts_at,
        endsAt: order.ends_at,
        amountPaise: order.amount_paise,
        payBy: order.pay_by ?? order.created_at,
      };
    },

    /**
     * The payment window for a payment link (its page's Pay button), until its
     * time to pay by. A gateway whose page is given once (PhonePe) gets a new
     * order when the kept page ran out or its order failed, and nothing is on its
     * way on the old one. `again`: the page opened it before.
     */
    creditLinkCheckout: async (id: string, again = false): Promise<Omit<CreditLinkCheckoutResponse, "ok">> => {
      const order = await creditLinkOf(id);
      const state = creditLinkState(order);
      if (state !== "waiting" && state !== "failed") throw new BookingProblem(409, "not_payable", "This payment link can't be paid now.");
      const gateway = gatewayById(order.provider);
      if (!gateway?.configured) throw new BookingProblem(503, "not_configured", "Payments are unavailable right now. Please try again.");
      let orderId = order.provider_order_id;
      const kept = gateway.pageOnce
        ? await keptPage(
            gateway,
            { orderId, url: order.checkout_url, expiresAt: order.checkout_expires_at, ask: again || order.status === "failed" },
            { orderId: order.id, email: order.email, provider: order.provider, amountPaise: order.amount_paise },
          )
        : null;
      let page = kept;
      // Trying again after a failed attempt: waiting again, so the page's check doesn't stop at the old failure.
      if (order.status === "failed") await db.update(`plan_orders?id=eq.${q(order.id)}&status=eq.failed`, { status: "created" });
      if (gateway.pageOnce && !kept) {
        let made: { orderId: string; page?: CheckoutPage };
        try {
          made = await gateway.createOrder({
            amountPaise: order.amount_paise,
            receipt: `credits-${order.id.slice(0, 30)}`,
            notes: { kind: "credits", email: order.email },
            holdForMinutes: 20,
            payBy: order.pay_by ?? iso(now() + 20 * MINUTE),
            customer: { name: order.contact_name || order.email, email: order.email, phone: order.contact_phone },
            returnUrl: creditLinkUrl(order),
          });
        } catch (error) {
          console.error(`${gateway.id} new credits order failed`, error);
          await problems.note({ kind: "not_opened", orderId: order.id, email: order.email, provider: gateway.id, attempt: `order-${order.id}-${now()}`, reason: errorWords(error), amountPaise: order.amount_paise });
          throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
        }
        if (!made.page) throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
        // Only while the old order is still the one kept: two clicks at once make one new order count.
        const [moved] = await db.update<PlanOrderRow>(
          `plan_orders?id=eq.${q(order.id)}&provider_order_id=eq.${q(order.provider_order_id)}&status=eq.created`,
          { provider_order_id: made.orderId, checkout_url: made.page.url, checkout_expires_at: made.page.expiresAt },
        );
        if (!moved) throw new BookingProblem(409, "payment_in_progress", "A payment for these credits is already on its way. Please wait a moment.");
        orderId = made.orderId;
        page = made.page;
      }
      return {
        checkout: await gateway.checkout(orderId, page),
        amountPaise: order.amount_paise,
        currency: "INR",
        payBy: order.pay_by ?? iso(now()),
        contact: { name: order.contact_name, email: order.email, phone: order.contact_phone },
      };
    },

    /** Siddhesh takes back a payment link not paid yet (its page says so; nobody is emailed). A payment already on its way still gives the credits. */
    cancelCreditLink: async (id: string): Promise<void> => {
      const order = await creditLinkOf(id);
      const [cancelled] = await db.update(`plan_orders?id=eq.${q(order.id)}&status=in.(created,failed)`, { status: "cancelled" });
      if (!cancelled) throw new BookingProblem(409, "not_cancellable", "This payment link was paid or cancelled already.");
    },

    /**
     * Buying a plan online (docs/subscriptions/SKILL.md → Buying a plan online):
     * a guest by email (signed in or not), priced at the plan's price after any
     * sale, charged in full (a plan is a direct sale, not a held request). It
     * records the purchase in `plan_orders` and returns the gateway order; the
     * subscription is made when the payment succeeds. Buying the same plan while
     * one still runs is a renewal that starts the day after the current ends.
     */
    purchasePlan: async (input: PlanOrderRequest): Promise<PlanOrderResponse> => {
      const [plan] = await db.select<{ id: string; name: unknown; description: unknown; ribbon: unknown; lines: unknown; price_paise: number; validity_count: number; validity_unit: string }>(
        `subscription_plans?select=*&id=eq.${q(input.planId)}&shown=eq.true&active=eq.true&archived_at=is.null`,
      );
      if (!plan) throw new BookingProblem(404, "unknown_plan", "No such plan, or it isn't on sale.");
      const name = cleanPlanWords(plan.name, PLAN_LIMITS.name);
      const validity = cleanValidity({ count: plan.validity_count, unit: plan.validity_unit });
      const lines = cleanPlanLines(plan.lines);
      if (!name || !validity || lines.length === 0) throw new BookingProblem(409, "unknown_plan", "This plan isn't complete.");
      const { gateway } = await chosenGateway();
      if ((await content.bookingMode()) === "whatsapp" || !gateway.configured) throw new BookingProblem(503, "not_configured", "Online payment isn't open yet.");
      const sales = await offers.planSales([{ id: plan.id, pricePaise: plan.price_paise }]);
      const amountPaise = plan.price_paise - Math.min(plan.price_paise, sales[plan.id]?.offPaise ?? 0);
      if (!(amountPaise > 0)) throw new BookingProblem(409, "price_changed", "This plan can't be bought online.");
      if (input.expectPaise !== undefined && input.expectPaise !== amountPaise) throw new BookingProblem(409, "price_changed", "The price changed. Please check it before paying.");
      const email = input.contact.email.trim().toLowerCase();
      const locale = input.locale;
      const { startsAt, endsAt } = await planStartEnd(email, plan.id, validity);
      const snapshot: PlanSnapshot = { name, lines, validity };
      const description = cleanPlanWords(plan.description, PLAN_LIMITS.description);
      if (description) snapshot.description = description;
      const ribbon = cleanPlanWords(plan.ribbon, PLAN_LIMITS.ribbon);
      if (ribbon) snapshot.ribbon = ribbon;
      const receipt = `plan-${crypto.randomUUID().slice(0, 30)}`;
      let orderId: string;
      let page: CheckoutPage | undefined;
      try {
        ({ orderId, page } = await gateway.createOrder({
          amountPaise,
          receipt,
          notes: { kind: "plan", plan_id: plan.id, email },
          holdForMinutes: 20,
          payBy: iso(now() + 20 * MINUTE),
          customer: { name: input.contact.name.trim() || email, email, phone: input.contact.phone },
          returnUrl: `${env.siteUrl}/${locale}/account/#plans`,
        }));
      } catch (error) {
        console.error(`${gateway.id} plan order failed`, error);
        throw new BookingProblem(502, "payment_unavailable", "Payments are unavailable right now. Please try again.");
      }
      const order = await db.insert<PlanOrderRow>("plan_orders", {
        plan_id: plan.id,
        snapshot,
        email,
        contact_name: input.contact.name.trim().slice(0, 80),
        contact_phone: input.contact.phone,
        locale,
        starts_at: iso(startsAt),
        ends_at: iso(endsAt),
        amount_paise: amountPaise,
        provider: gateway.id,
        provider_order_id: orderId,
        status: "created",
        marketing: Boolean(input.marketing),
        ...visitColumns(input),
      });
      return { ok: true, orderId: order.id, checkout: await gateway.checkout(orderId, page), amountPaise, currency: "INR" };
    },

    /** The payment window's result for a plan order: verify it, then make the subscription (idempotent). Returns the purchase's state. */
    verifyPlanPayment: async (id: string, result: Record<string, string>): Promise<Omit<PlanOrderStatusResponse, "ok">> => {
      const [order] = await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(id)}`);
      if (!order) throw new BookingProblem(404, "not_found", "No such order.");
      const gateway = gatewayById(order.provider);
      const paid = gateway ? await gateway.verifyResult(result) : null;
      if (!paid || paid.orderId !== order.provider_order_id) throw new BookingProblem(400, "bad_signature", "The payment couldn't be verified.");
      await finalizePlanOrder(order.provider, order.provider_order_id, paid.paymentId, paid.captured ?? false);
      const [after] = await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(id)}`);
      return planOrderState(after ?? order);
    },

    /** How a plan purchase stands, for the client's check after paying (the webhook may make the subscription first). */
    planOrderStatus: async (id: string): Promise<Omit<PlanOrderStatusResponse, "ok">> => {
      const [order] = await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(id)}`);
      if (!order) throw new BookingProblem(404, "not_found", "No such order.");
      return planOrderState(order);
    },

    /** The gateway's webhook says a plan order was paid: make the subscription (idempotent). Returns whether it was a plan order. */
    finalizePlanPayment: (provider: string, orderId: string, paymentId: string, captured: boolean): Promise<boolean> => finalizePlanOrder(provider, orderId, paymentId, captured),

    /** The gateway's webhook says a payment for a plan order failed: mark it so, so the client can start again. */
    failPlanOrder: async (
      provider: string,
      orderId: string,
      failed: { paymentId: string; reason: string | null; code?: string | null; source?: string | null; method?: string | null } | null = null,
    ): Promise<void> => {
      const [order] = await db.select<PlanOrderRow>(`plan_orders?select=*&provider=eq.${q(provider)}&provider_order_id=eq.${q(orderId)}`);
      if (!order) return;
      if (failed) {
        const { paymentId, ...details } = failed;
        await problems.note({ kind: "error", orderId: order.id, email: order.email, provider, attempt: paymentId, ...details, amountPaise: order.amount_paise });
      }
      await db.update(`plan_orders?id=eq.${q(order.id)}&status=eq.created`, { status: "failed" });
    },

    recordAuthorization,

    recordFailure,

    /**
     * What only the browser sees (`POST /api/payments/problem`, for Insights):
     * the payment window closed without paying and without an error
     * (`dropped`), or never opened (`not_opened`), on a booking or a plan
     * order that's still unpaid. Anything else is ignored. `attempt` is the
     * browser's own id for that try, so a report sent twice counts once.
     */
    remindPayment,

    /** Team → Send me a test: last week's Monday email to this owner now. Resolves false when it couldn't go. */
    sendWeeklyTest: (email: string) => weekly.sendTest(email),

    reportPaymentProblem: async (input: PaymentProblemRequest): Promise<void> => {
      const reason = input.reason?.trim().slice(0, 200) || null;
      const attempt = `web-${input.attempt}`;
      if (input.bookingId) {
        const booking = await bookingById(input.bookingId);
        if (!booking || (booking.status !== "held" && booking.status !== "expired")) return;
        const payment = await paymentOf(booking.id);
        if (payment && payment.status !== "created" && payment.status !== "failed") return;
        await problems.note({ kind: input.kind, bookingId: booking.id, email: booking.contact_email, provider: payment?.provider ?? null, attempt, reason, amountPaise: payment?.amount_paise ?? booking.amount_paise });
        return;
      }
      if (!input.orderId) return;
      const [order] = await db.select<PlanOrderRow>(`plan_orders?select=*&id=eq.${q(input.orderId)}`);
      if (!order || (order.status !== "created" && order.status !== "failed")) return;
      await problems.note({ kind: input.kind, orderId: order.id, email: order.email, provider: order.provider, attempt, reason, amountPaise: order.amount_paise });
    },

    /**
     * The client's "checking your payment" screen: while a recent booking
     * still waits for its payment, asks the gateway how the attempts went and
     * records what it says (a payment that went through moves the booking on
     * as the webhook would; a failure keeps its reason), so the answer
     * doesn't depend on the webhook arriving. Then says paid, failed or
     * pending (an attempt still in progress, or none made).
     */
    checkPayment: async (bookingId: string): Promise<Omit<PaymentCheckResponse, "ok">> => {
      let booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      let payment = await paymentOf(booking.id);
      const waiting =
        payment !== null &&
        (payment.status === "created" || payment.status === "failed") &&
        (booking.status === "held" || booking.status === "expired") &&
        now() - Date.parse(booking.created_at) < CHECK_GATEWAY_FOR;
      let underWay = false;
      if (payment && waiting) {
        let attempts: Awaited<ReturnType<PaymentProvider["attempts"]>> = [];
        try {
          attempts = await gatewayOf(payment).attempts(payment.provider_order_id);
        } catch (error) {
          console.error(`${payment.provider} payments not readable`, error);
        }
        // Every failed try (not just the last), each noted once, for Insights.
        await problems.noteAttempts(attempts, { bookingId: booking.id, email: booking.contact_email, provider: payment.provider, amountPaise: payment.amount_paise });
        const through = attempts.find((attempt) => attempt.status === "authorized" || attempt.status === "captured");
        // A new try still on its way: not failed yet, whatever an earlier one did.
        underWay = !through && attempts.some((attempt) => attempt.status === "created");
        const latestFailed = attempts.filter((attempt) => attempt.status === "failed").sort((a, b) => b.createdAt - a.createdAt)[0];
        if (through) {
          await recordAuthorization(payment.provider, payment.provider_order_id, through.id, through.method, through.status === "captured", through);
        } else if (latestFailed && !underWay) {
          await recordFailure(payment.provider, payment.provider_order_id, latestFailed.id, latestFailed.failureReason, {
            code: latestFailed.failureCode ?? null,
            source: latestFailed.failureSource ?? null,
            method: latestFailed.method,
          });
        }
        booking = (await bookingById(bookingId)) ?? booking;
        payment = await paymentOf(booking.id);
      }
      const state = paymentState(booking, payment);
      return { state: underWay && state === "failed" ? "pending" : state, booking: toPublic(booking, payment) };
    },

    /**
     * Notes a capture the gateway reports: normally the one `confirm` just
     * made. On an order nobody had paid yet it means the client paid and the
     * money was charged at once (a gateway that can't hold): that's a payment
     * like any other, and the request goes to Siddhesh.
     */
    recordCapture: async (provider: string, orderId: string, paymentId: string, method: string | null, charged: Charged = {}): Promise<boolean> => {
      const payment = await paymentByOrder(provider, orderId);
      if (!payment) return false;
      if (payment.status === "created" || payment.status === "failed") {
        await recordAuthorization(provider, orderId, paymentId, method, true, charged);
        return true;
      }
      await markReceived(payment, { provider_payment_id: paymentId });
      return true;
    },

    settleRefund,

    /** A booking as its status page shows it. */
    publicBooking: publicById,

    /** The booking's payment row (the verify route checks it belongs to the booking). */
    paymentOf,

    /**
     * The team corrects or adds what a client shared (told on the phone, a
     * typo), on any booking. Like New booking, it takes what they have (the
     * form's required fields aren't forced); the contact details are changed
     * by owners on the client's page. Noted in the history; nobody is emailed.
     */
    updateDetailsByTeam: async (bookingId: string, input: BookingDetailsInput): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const service = formOfBooking(booking, (await content.services()).find((item) => item.slug === booking.service_slug));
      const checked = service ? sharedDetails(service, input, false).details : input;
      const details = JSON.parse(JSON.stringify(checked)) as Record<string, unknown>;
      if (JSON.stringify(details) === JSON.stringify(booking.details)) return publicById(booking.id);
      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}`, { details });
      if (!updated) throw new BookingProblem(409, "cannot_edit", "This booking just changed. Please reload.");
      await db.insert("booking_events", { booking_id: booking.id, kind: "details_changed_by_team", from_status: updated.status, to_status: updated.status });
      return toPublic(updated, await shownPaymentOf(updated.id));
    },

    /**
     * An owner sets or corrects how a booking paid directly was paid (UPI,
     * bank transfer…) and its reference, for invoices. Only on bookings paid
     * directly (`outside`), in any state. Noted in the history without the
     * values (the team reads the history, not money); nobody is emailed.
     */
    updateDirectPayment: async (bookingId: string, input: DirectPaymentRequest): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.paid_by !== "outside") throw new BookingProblem(409, "not_direct", "Only a booking paid directly has these.");
      const patch = { paid_via: input.method ?? null, paid_reference: cleanReference(input.reference) };
      if (patch.paid_via === (booking.paid_via ?? null) && patch.paid_reference === (booking.paid_reference ?? null)) return publicById(booking.id);
      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}`, patch);
      if (!updated) throw new BookingProblem(409, "cannot_edit", "This booking just changed. Please reload.");
      await db.insert("booking_events", { booking_id: booking.id, kind: "direct_payment_changed", from_status: updated.status, to_status: updated.status });
      return toPublic(updated, null);
    },

    /**
     * The client changes what they shared (birth details, partner, property,
     * question) or their WhatsApp number, until the session starts. The
     * consultation's form rules still apply; the team is emailed and the
     * booking's history notes it. Nothing changed: nothing happens.
     */
    updateDetails: async (bookingId: string, userId: string, input: { details: BookingDetailsInput; phone: string }): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking || booking.user_id !== userId) throw new BookingProblem(404, "not_found", "No such booking.");
      if ((booking.status !== "awaiting_approval" && booking.status !== "confirmed") || Date.parse(booking.starts_at) <= now()) {
        throw new BookingProblem(409, "cannot_edit", "These details can't be changed any more.");
      }
      // Answers are checked against the form the booking was made with (a combo's, or the extra questions then).
      const service = formOfBooking(booking, (await content.services()).find((item) => item.slug === booking.service_slug));
      const checked = service ? sharedDetails(service, input.details, true).details : input.details;
      const details = JSON.parse(JSON.stringify(checked)) as Record<string, unknown>;
      if (JSON.stringify(details) === JSON.stringify(booking.details) && input.phone === booking.contact_phone) return publicById(booking.id);

      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}&status=in.(awaiting_approval,confirmed)`, { details, contact_phone: input.phone });
      if (!updated) throw new BookingProblem(409, "cannot_edit", "This booking just changed. Please reload.");
      await db.insert("booking_events", { booking_id: booking.id, kind: "details_changed", from_status: updated.status, to_status: updated.status });
      const ctx = await context(updated);
      await emailOwners((locale) => ownerDetailsChangedEmail({ ...ctx, locale }), `details-${updated.id}-${now()}`);
      await notifyStaff(updated, "details");
      return toPublic(updated, await shownPaymentOf(updated.id));
    },

    /**
     * The client cancels their own booking: a held payment is released, a
     * charged one refunded under the policy, and the calendar event removed.
     */
    cancel: async (bookingId: string, userId: string): Promise<{ booking: PublicBooking; terms: CancellationTerms }> => {
      const booking = await bookingById(bookingId);
      if (!booking || booking.user_id !== userId) throw new BookingProblem(404, "not_found", "No such booking.");
      // Paid to Siddhesh directly, made free by him, or covered by a plan's credit: changed through him (WhatsApp), not here.
      // A free request they made themselves (an offer) they can cancel.
      if (booking.paid_by === "outside" || booking.paid_by === "subscription" || (booking.paid_by === "free" && booking.made_by)) {
        throw new BookingProblem(409, "cannot_cancel", "Please message Siddhesh to change this booking.");
      }
      const terms = cancellationTerms({ status: booking.status, startsAt: booking.starts_at, amountPaise: booking.amount_paise, now: now(), rules: bookingConfig });
      if (!terms) throw new BookingProblem(409, "cannot_cancel", "This booking can't be cancelled now.");
      const payment = await paymentOf(booking.id);

      let told = terms;
      if (terms.kind === "release") {
        const moved = await move(booking, ["awaiting_approval"], "cancelled", "cancelled_by_client");
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        // Already charged (a gateway that can't hold): refunded in full instead.
        const refunded = await giveBack(booking, "client_cancelled");
        if (refunded !== undefined) told = { kind: "refund", percent: 100, amountPaise: refunded };
      } else if (terms.amountPaise === 0) {
        // Less than 24 hours before: cancelled without a refund, under the policy.
        const moved = await move(booking, ["confirmed"], "cancelled", "cancelled_by_client", { note: booking.amount_paise > 0 ? "no refund (late)" : undefined });
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        await removeCalendarEvent(booking);
      } else {
        const moved = await move(booking, ["confirmed"], "refund_pending", "cancelled_by_client", { note: `refund ${terms.percent}%` });
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        if (!payment) {
          await move(booking, ["refund_pending"], "confirmed", "refund_failed");
          throw new BookingProblem(502, "refund_failed", "The refund couldn't be started. Please try again.");
        }
        // The gateway refunds it, or the owners send it by hand: the cancellation stands either way.
        await refund(booking, payment, terms.amountPaise, "client_cancelled");
        await removeCalendarEvent(booking);
      }

      const ctx = await context(booking);
      await send(booking.contact_email, bookingCancelledEmail({ ...ctx, terms: told }), `cancelled-${booking.id}`);
      await emailOwners((locale) => ownerCancelledEmail({ ...ctx, locale, returnedPaise: terms.amountPaise }), `owner-cancelled-${booking.id}`);
      await notifyStaff(booking, "cancelled");
      // What actually happened: a request charged at once (a gateway that can't hold) was refunded, not released.
      return { booking: await publicById(booking.id), terms: told };
    },

    /** Open times for a consultation as the owner sees them (no minimum notice, further ahead), for booking it himself. */
    ownerServiceTimes: async (slug: string): Promise<AvailabilityDay[]> => {
      const service = (await content.services()).find((item) => item.slug === slug);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const rules = ownerRulesOf(await loadRules());
      return openSlots({ rules, durationMinutes: service.durationMinutes, now: now(), ...(await busyTimes(rules)) });
    },

    /**
     * A booking Siddhesh (or an admin) makes for a client who called or wrote:
     * any consultation (a hidden one too), any future time that doesn't overlap
     * a confirmed session, and as much of the details as he has (the client can
     * add the rest from their account). It joins the client's account when the
     * email has one. Paid to him or free: confirmed at once, with the calendar
     * event and Meet, and the client's confirmation. A payment link: the time
     * waits for the client until `payBy` (the sweep lets it go after), and
     * paying confirms it by itself.
     */
    createByOwner: async (input: CreateOwnerBookingRequest, adminId: string): Promise<Omit<CreateOwnerBookingResponse, "ok">> => {
      const service = (await content.services()).find((item) => item.slug === input.service);
      if (!service) throw new BookingProblem(404, "unknown_service", "No such consultation.");
      const start = Date.parse(input.startsAt);
      if (!(start > now())) throw new BookingProblem(400, "in_past", "Choose a time that hasn't passed.");
      const rules = await loadRules();
      const end = start + service.durationMinutes * MINUTE;
      if (await confirmedIn("", start, end + rules.gapMinutes * MINUTE)) {
        throw new BookingProblem(409, "time_taken", "Another session is already confirmed at this time.");
      }
      const link = input.payment.kind === "link" ? input.payment : null;
      const payBy = link ? Date.parse(link.payBy) : 0;
      const gateway = link ? (await chosenGateway()).gateway : payments;
      if (link && (!onlinePayments || !gateway.configured)) throw new BookingProblem(503, "not_configured", "Online payments aren't set up yet.");
      // Links already sent stay payable until their deadline; only new ones stop.
      if (link && (await content.bookingMode()) === "whatsapp") throw new BookingProblem(409, "online_off", "Clients book on WhatsApp now, so payment links are off.");
      if (link && (!(payBy >= now() + 10 * MINUTE) || payBy > start)) {
        throw new BookingProblem(400, "bad_deadline", "The time to pay by must be at least 10 minutes away, and before the session.");
      }
      const amountPaise = input.payment.kind === "free" || input.payment.kind === "subscription" ? 0 : input.payment.amountPaise;
      // Paid directly: how, and its reference (for invoices), when given.
      const direct = input.payment.kind === "outside" ? { paid_via: input.payment.method ?? null, paid_reference: cleanReference(input.payment.reference) } : null;
      const shared = sharedDetails(service, input.details, false);
      const email = input.contact.email.trim().toLowerCase();
      // Paid with a credit of the client's plan: the one ending soonest that covers it at that time.
      const credit = input.payment.kind === "subscription" ? await creditFor(email, service.slug, iso(start)) : null;
      const [account] = await db.select<{ id: string }>(`profiles?select=id&email=eq.${q(email)}`);
      // From the client's WhatsApp message: their website visits (Insights → Tracking).
      const fromWebsite = input.websiteRef?.trim() ? await visitByRef(input.websiteRef) : null;
      const websiteRef = input.websiteRef?.trim() ? (fromWebsite ? ("linked" as const) : ("not_found" as const)) : undefined;

      let booking: BookingRow;
      try {
        booking = await db.insert<BookingRow>("bookings", {
          user_id: account?.id ?? null,
          service_slug: service.slug,
          starts_at: iso(start),
          ends_at: iso(end),
          gap_minutes: rules.gapMinutes,
          status: link ? "held" : "confirmed",
          hold_expires_at: link ? iso(payBy) : null,
          contact_name: input.contact.name.trim(),
          contact_email: email,
          contact_phone: input.contact.phone,
          locale: input.locale,
          details: shared.details,
          combo: shared.combo,
          questions: shared.questions,
          amount_paise: amountPaise,
          made_by: adminId,
          paid_by: link ? "online" : input.payment.kind,
          ...(direct ?? {}),
          ...(fromWebsite ?? {}),
          ...(credit
            ? {
                subscription_id: credit.subscription.id,
                subscription_line: credit.lineId,
                plan_label: planWordsIn(credit.subscription.plan?.name, input.locale) || null,
              }
            : {}),
        });
      } catch (error) {
        if (error instanceof DbError && error.code === OVERLAP) throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
        if (creditRefused(error)) throw new BookingProblem(409, "no_credit", "used_up");
        throw error;
      }
      await db.insert("booking_events", {
        booking_id: booking.id,
        kind: "made_by_owner",
        from_status: null,
        to_status: booking.status,
        note: input.note?.trim().slice(0, 400) || null,
      });
      await saveClient({ email, name: booking.contact_name, phone: booking.contact_phone, locale: booking.locale, birth: input.details.birth ?? null }, adminId);

      if (link) {
        try {
          const { orderId, page } = await gateway.createOrder({
            amountPaise,
            receipt: booking.reference,
            notes: { booking_id: booking.id, reference: booking.reference, service: service.slug },
            holdForMinutes: rules.captureWindowMinutes,
            payBy: iso(payBy),
            customer: customerOf(booking),
            returnUrl: statusPageOf(booking),
          });
          await db.insert("payments", { booking_id: booking.id, provider: gateway.id, provider_order_id: orderId, amount_paise: amountPaise, status: "created", ...pageColumns(page) });
        } catch (error) {
          console.error(`${gateway.id} order failed`, error);
          await move(booking, ["held"], "cancelled", "order_failed", { note: error instanceof Error ? error.message.slice(0, 400) : undefined });
          throw new BookingProblem(502, "payment_unavailable", "The payment link couldn't be made. Please try again.");
        }
        if (input.notify) await send(booking.contact_email, paymentLinkEmail(await context(booking)), `paylink-${booking.id}`);
        return { booking: toPublic(booking, await shownPaymentOf(booking.id)), ...(websiteRef ? { websiteRef } : {}) };
      }

      const { calendar, patch } = await calendarFor(booking, start, end);
      const [updated] = Object.keys(patch).length > 0 ? await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}`, patch) : [];
      const confirmed = updated ?? booking;
      if (input.notify) {
        await send(confirmed.contact_email, bookingConfirmedEmail(await context(confirmed)), `confirmed-${confirmed.id}`);
        await notifyClient(confirmed, "confirmed");
      }
      return { booking: toPublic(confirmed, null), calendar, ...(websiteRef ? { websiteRef } : {}) };
    },

    /**
     * The payment window for paying a payment link (the status page's Pay
     * button), or for paying again on the booking page while its time is held.
     * `again`: that page opened it before, so the gateway is asked whether the
     * order still takes payments.
     */
    checkout: async (bookingId: string, again = false): Promise<Omit<BookingCheckoutResponse, "ok">> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const payment = await paymentOf(booking.id);
      const held = booking.status === "held" && booking.hold_expires_at !== null && Date.parse(booking.hold_expires_at) > now();
      if (!held || !payment || (payment.status !== "created" && payment.status !== "failed")) {
        throw new BookingProblem(409, "not_payable", "This booking can't be paid now.");
      }
      const gateway = gatewayOf(payment);
      const { orderId, page } = gateway.pageOnce ? await freshPage(booking, payment, gateway, again) : { orderId: payment.provider_order_id, page: null };
      return {
        checkout: await gateway.checkout(orderId, page),
        amountPaise: payment.amount_paise,
        currency: "INR",
        holdExpiresAt: booking.hold_expires_at ?? iso(now()),
        // Only a payment link's page needs them; the booking page has what the client typed, so they aren't given out.
        contact: payable(booking) ? { name: booking.contact_name, email: booking.contact_email, phone: booking.contact_phone } : { name: "", email: "", phone: "" },
      };
    },

    /** Times a request or confirmed session can move to (for the owner). */
    ownerTimes: async (bookingId: string): Promise<AvailabilityDay[]> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "awaiting_approval" && booking.status !== "confirmed") {
        throw new BookingProblem(409, "not_movable", "This booking can't be moved now.");
      }
      return ownerTimesFor(booking);
    },

    /**
     * Siddhesh confirms a request, at the asked time or at `startsAt` (agreed
     * with the client): the held payment is charged (already charged with a
     * gateway that can't hold), the session goes into
     * his Google Calendar with a Meet link (Google invites the client), and
     * the client gets the confirmation email. A time already confirmed for
     * someone else is refused before anything is charged.
     */
    confirm: async (
      bookingId: string,
      startsAt?: string,
      endsAt?: string,
    ): Promise<{ booking: PublicBooking; calendar: "added" | "not_connected" | "failed" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "awaiting_approval") throw new BookingProblem(409, "not_awaiting", "This booking isn't waiting for confirmation.");
      const payment = await paymentOf(booking.id);
      if (!nothingToCharge(booking, payment) && (!payment?.provider_payment_id || (payment.status !== "authorized" && payment.status !== "captured"))) {
        throw new BookingProblem(409, "no_payment", "This booking has no held payment to charge.");
      }

      // Another time (any time Siddhesh chose, outside his hours too) and/or another length.
      const moving = startsAt !== undefined && Date.parse(startsAt) !== Date.parse(booking.starts_at);
      const start = moving ? Date.parse(startsAt) : Date.parse(booking.starts_at);
      const end = endsAt ? Date.parse(endsAt) : start + durationOf(booking);
      const retimed = moving || end !== Date.parse(booking.ends_at);
      if (moving && !(start > now())) throw new BookingProblem(400, "in_past", "Choose a time that hasn't passed.");
      if (retimed && !(end - start >= sessionLength.minMinutes * MINUTE && end - start <= sessionLength.maxMinutes * MINUTE)) {
        throw new BookingProblem(400, "bad_length", `A session runs from ${sessionLength.minMinutes} minutes to ${sessionLength.maxMinutes / 60} hours.`);
      }
      if (await confirmedIn(booking.id, start, end + gapOf(booking))) {
        throw new BookingProblem(409, "time_taken", "Another session is already confirmed at this time. Confirm this one at another time, or decline it.");
      }

      if (payment?.provider_payment_id && payment.status === "authorized") {
        try {
          await gatewayOf(payment).capture(payment.provider_payment_id, payment.amount_paise);
        } catch (error) {
          console.error("capture failed", error);
          await noteChargeFailed(payment, error);
          const message = error instanceof PaymentError ? error.message : "The payment couldn't be charged.";
          throw new BookingProblem(502, "capture_failed", message);
        }
        await markReceived(payment);
      }

      let calendar: "added" | "not_connected" | "failed" = "not_connected";
      let patch: Record<string, string | null> = retimed ? { starts_at: iso(start), ends_at: iso(end) } : {};
      if (google.configured && (await google.status()).connected) {
        try {
          const event = await meetEventFor(booking, start, end);
          patch = { ...patch, meet_url: event.meetUrl, calendar_event_id: event.eventId };
          calendar = "added";
        } catch (error) {
          console.error("calendar event failed", error);
          calendar = "failed";
        }
      }

      let moved: BookingRow | null;
      try {
        moved = await move(booking, ["awaiting_approval"], "confirmed", moving ? "confirmed_new_time" : "confirmed", {
          note: moving ? booking.starts_at : undefined,
          patch,
        });
      } catch (error) {
        if (!(error instanceof DbError && error.code === OVERLAP)) throw error;
        // Another session was confirmed in this time a moment ago: give the money back.
        console.error(`confirm raced for ${booking.id}; refunding`);
        if (typeof patch.calendar_event_id === "string") await google.deleteEvent(patch.calendar_event_id).catch(() => undefined);
        if (payment?.status === "captured") await refund(booking, payment, payment.amount_paise, "time_taken");
        throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
      }
      if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
      await send(moved.contact_email, bookingConfirmedEmail({ ...(await context(moved)), previous: moving ? booking.starts_at : undefined }), `confirmed-${moved.id}`);
      await notifyClient(moved, "confirmed");
      return { booking: toPublic(moved, await shownPaymentOf(moved.id)), calendar };
    },

    /**
     * A meeting link for a confirmed session that has none (it was confirmed
     * before Google Calendar was connected, or making the event failed): a
     * calendar event with a new Meet (Google invites the client), or a Meet
     * link Siddhesh `pasted`. Either way the client is emailed the link, and
     * the website and the dashboard show it.
     */
    addMeet: async (bookingId: string, pasted?: string): Promise<{ booking: PublicBooking; calendar: "added" | "pasted" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "confirmed") throw new BookingProblem(409, "not_confirmed", "Only a confirmed session gets a meeting link.");
      if (Date.parse(booking.ends_at) <= now()) throw new BookingProblem(409, "ended", "This session has already ended.");
      if (booking.meet_url) throw new BookingProblem(409, "has_meet", "This session already has a meeting link.");

      let patch: Record<string, string>;
      if (pasted) {
        patch = { meet_url: pasted };
      } else {
        if (!google.configured || !(await google.status()).connected) {
          throw new BookingProblem(409, "not_connected", "Connect Google Calendar first, or paste a link.");
        }
        let made: Awaited<ReturnType<typeof googleMeetFor>>;
        try {
          made = await googleMeetFor(booking);
        } catch (error) {
          console.error("calendar event failed", error);
          throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't make the event. Try again, or paste a link.");
        }
        if (!made.meet_url) throw new BookingProblem(502, "meet_missing", "The event is in the calendar, but Google gave no Meet link. Paste a link instead.");
        patch = { meet_url: made.meet_url, calendar_event_id: made.calendar_event_id };
      }

      const updated = await saveMeet(booking, patch);
      if (!updated) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");
      return { booking: toPublic(updated, await shownPaymentOf(updated.id)), calendar: pasted ? "pasted" : "added" };
    },

    /**
     * Siddhesh changes a confirmed session's meeting link (any https link,
     * already cleaned by `meetingLink`): saved, noted in the history
     * (`meet_changed`, with the new link), the calendar event's link changed
     * (Google's own Meet taken off, so the invitation shows the new link only;
     * Google tells the client), and the client emailed "Your meeting link has
     * changed" with the app's notification when `notify`. A session without a
     * link gets it as a pasted one (`addMeet`). The same link changes nothing.
     */
    changeMeet: async (bookingId: string, url: string, notify: boolean): Promise<{ booking: PublicBooking; calendar: "updated" | "not_connected" | "failed" | "pasted" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "confirmed") throw new BookingProblem(409, "not_confirmed", "Only a confirmed session has a meeting link.");
      if (Date.parse(booking.ends_at) <= now()) throw new BookingProblem(409, "ended", "This session has already ended.");
      if (!booking.meet_url) {
        const added = await saveMeet(booking, { meet_url: url });
        if (!added) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");
        return { booking: toPublic(added, await shownPaymentOf(added.id)), calendar: "pasted" };
      }
      if (booking.meet_url === url) return { booking: await publicById(booking.id), calendar: "pasted" };

      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}&status=eq.confirmed&meet_url=eq.${q(booking.meet_url)}`, { meet_url: url });
      if (!updated) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");
      await noteOn(updated.id, "meet_changed", url);

      let calendar: "updated" | "not_connected" | "failed" | "pasted" = "pasted";
      if (updated.calendar_event_id) {
        if (!google.configured || !(await google.connected().catch(() => false))) calendar = "not_connected";
        else {
          try {
            await google.setEventLink(updated.calendar_event_id, url, [`Vidhilikhit · ${updated.reference}`, updated.contact_phone, url].filter(Boolean).join("\n"));
            calendar = "updated";
          } catch (error) {
            console.error("calendar event link not changed", error);
            calendar = "failed";
          }
        }
      }
      if (notify) {
        await send(updated.contact_email, meetChangedEmail(await context(updated)), `meet-changed-${updated.id}-${now()}`);
        await notifyClient(updated, "meet");
      }
      return { booking: toPublic(updated, await shownPaymentOf(updated.id)), calendar };
    },

    /**
     * Siddhesh moves a confirmed session (agreed with the client) to any time
     * that doesn't clash with another confirmed session (outside his hours
     * too: he decides), and/or changes its length (`endsAt`; a running
     * session can be made longer or shorter). The calendar event follows
     * (Google tells the client); a new start also emails the client.
     */
    reschedule: async (bookingId: string, startsAt: string, endsAt?: string): Promise<{ booking: PublicBooking; calendar: "moved" | "not_connected" | "failed" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status !== "confirmed") {
        throw new BookingProblem(409, "not_confirmed", "Only a confirmed session can be moved. Confirm a request at another time instead.");
      }
      const start = Date.parse(startsAt);
      const end = endsAt ? Date.parse(endsAt) : start + durationOf(booking);
      const newStart = start !== Date.parse(booking.starts_at);
      if (start === Date.parse(booking.starts_at) && end === Date.parse(booking.ends_at)) return { booking: await publicById(booking.id), calendar: "not_connected" };
      if (Date.parse(booking.ends_at) <= now()) throw new BookingProblem(409, "ended", "This session has already ended.");
      if (newStart && Date.parse(booking.starts_at) <= now()) throw new BookingProblem(409, "started", "This session has already started; only its end can change.");
      if (newStart && !(start > now())) throw new BookingProblem(400, "in_past", "Choose a time that hasn't passed.");
      if (!(end > now())) throw new BookingProblem(400, "in_past", "Choose an end that hasn't passed.");
      if (!(end - start >= sessionLength.minMinutes * MINUTE && end - start <= sessionLength.maxMinutes * MINUTE)) {
        throw new BookingProblem(400, "bad_length", `A session runs from ${sessionLength.minMinutes} minutes to ${sessionLength.maxMinutes / 60} hours.`);
      }
      if (await confirmedIn(booking.id, start, end + gapOf(booking))) {
        throw new BookingProblem(409, "time_taken", "Another session is already confirmed at this time (with the break after it).");
      }

      let moved: BookingRow | null;
      try {
        moved = await move(booking, ["confirmed"], "confirmed", newStart ? "rescheduled" : "resized", {
          note: newStart ? booking.starts_at : booking.ends_at,
          patch: { starts_at: iso(start), ends_at: iso(end) },
        });
      } catch (error) {
        if (error instanceof DbError && error.code === OVERLAP) {
          throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
        }
        throw error;
      }
      if (!moved) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");

      let calendar: "moved" | "not_connected" | "failed" = "not_connected";
      if (booking.calendar_event_id) {
        try {
          await google.moveEvent(booking.calendar_event_id, iso(start), iso(end));
          calendar = "moved";
        } catch (error) {
          console.error("calendar event not moved", error);
          calendar = "failed";
        }
      }
      // A new length alone reaches the client through the calendar invitation.
      if (newStart) {
        await send(moved.contact_email, bookingMovedEmail({ ...(await context(moved)), previous: booking.starts_at }), `moved-${moved.id}-${start}`);
        await notifyClient(moved, "moved");
      }
      return { booking: toPublic(moved, await shownPaymentOf(moved.id)), calendar };
    },

    /**
     * Siddhesh declines: before confirming, the hold is released; a confirmed
     * session is refunded in full and its calendar event removed. Cancelling
     * a confirmed session is for owners only (`byOwner`).
     */
    decline: async (bookingId: string, note: string, byOwner = true): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      if (booking.status === "confirmed" && !byOwner) throw new BookingProblem(403, "owner_only", "Only an owner can cancel a session.");
      const trimmed = note.trim().slice(0, 400);

      if (booking.status === "held" && booking.made_by) {
        // A payment link nobody paid yet: the time is let go (no email; Siddhesh tells the client himself).
        const moved = await move(booking, ["held"], "cancelled", "cancelled_by_owner", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
      } else if (booking.status === "confirmed" && booking.paid_by !== "online") {
        // Paid to Siddhesh directly, or free: nothing to refund on the site.
        const moved = await move(booking, ["confirmed"], "cancelled", "cancelled_by_owner", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
        await removeCalendarEvent(booking);
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), note: trimmed }), `declined-${booking.id}`);
      } else if (booking.status === "awaiting_approval") {
        const moved = await move(booking, ["awaiting_approval"], "declined", "declined", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
        const refundPaise = await giveBack(booking, "declined");
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), note: trimmed, refundPaise }), `declined-${booking.id}`);
      } else if (booking.status === "confirmed") {
        const payment = await paymentOf(booking.id);
        if (!payment) throw new BookingProblem(409, "not_refundable", "This booking has no charged online payment to refund.");
        const left = (await paymentRefunds(payment)).sums.canRefundPaise;
        const moved = await move(booking, ["confirmed"], left > 0 ? "refund_pending" : "cancelled", "declined", { note: trimmed || undefined });
        if (!moved) throw new BookingProblem(409, "not_awaiting", "This booking just changed. Please reload.");
        // The gateway refunds it, or the owners send it by hand: the cancellation stands either way.
        if (left > 0) await refund(booking, payment, left, "declined");
        await removeCalendarEvent(booking);
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), note: trimmed, refundPaise: left }), `declined-${booking.id}`);
      } else {
        throw new BookingProblem(409, "not_awaiting", "This booking can't be declined now.");
      }
      // An unpaid payment link is let go quietly (Siddhesh tells the client); everyone else hears.
      if (!(booking.status === "held" && booking.made_by)) await notifyClient(booking, "declined");
      return publicById(booking.id);
    },

    /**
     * An owner gives money back on a charged online payment: any amount up to
     * what's left after earlier refunds (pending ones count). With `cancel`,
     * a confirmed session still to come is cancelled too (its calendar event
     * removed) and nothing back is allowed; without it the booking stays as
     * it is (a goodwill or part refund). The client is emailed when `notify`.
     */
    refundByOwner: async (bookingId: string, input: RefundRequest): Promise<{ booking: PublicBooking; refund?: "started" | "by_hand" }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const payment = await paymentOf(booking.id);
      if (booking.paid_by !== "online" || !payment?.provider_payment_id || payment.status !== "captured") {
        throw new BookingProblem(409, "not_refundable", "This booking has no charged online payment to refund.");
      }
      // What's still to send by hand is part of what can go back: a refund settles it first.
      const left = (await paymentRefunds(payment)).sums.canRefundPaise;
      const amount = input.amountPaise;
      if (amount > left) throw new BookingProblem(400, "too_much", "That's more than what's left to refund.");
      if (amount < REFUND_MIN_PAISE && !(input.cancel && amount === 0)) throw new BookingProblem(400, "too_little", "Refund at least ₹1.");
      const note = input.note?.trim().slice(0, 400) ?? "";
      let outcome: "started" | "by_hand" | undefined;

      if (input.cancel) {
        if (booking.status !== "confirmed" || Date.parse(booking.starts_at) <= now()) {
          throw new BookingProblem(409, "cannot_cancel", "Only a confirmed session that hasn't started can be cancelled.");
        }
        const moved = await move(booking, ["confirmed"], amount > 0 ? "refund_pending" : "cancelled", "cancelled_by_owner", { note: note || undefined });
        if (!moved) throw new BookingProblem(409, "cannot_cancel", "This booking just changed. Please reload.");
        // The gateway refunds it, or the owners send it by hand: the cancellation stands either way.
        if (amount > 0) outcome = await refund(booking, payment, amount, "owner_cancelled");
        await removeCalendarEvent(booking);
        if (input.notify) {
          await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), note, refundPaise: amount }), `declined-${booking.id}`);
          await notifyClient(booking, "declined");
        }
      } else {
        outcome = await refund(booking, payment, amount, "owner_refund");
        await db.insert("booking_events", { booking_id: booking.id, kind: "refunded_by_owner", from_status: booking.status, to_status: booking.status, note: note || null });
        if (input.notify) {
          await send(booking.contact_email, refundIssuedEmail({ ...(await context(booking)), note, refundPaise: amount }), `refund-${booking.id}-${now()}`);
          await notifyClient(booking, "refund");
        }
      }
      return { booking: await publicById(booking.id), ...(outcome ? { refund: outcome } : {}) };
    },

    /**
     * An owner records a refund sent by hand (docs/booking-payments/SKILL.md →
     * Refunds by hand): on a charged online payment (it settles any refund
     * still to send first) or on a booking paid directly. `replaces` gives up
     * a gateway refund stuck on its way: it's done by hand instead. Never
     * more than can still go back. The booking's history says who, how much,
     * when, how and the reference; a booking waiting for its refund is then
     * refunded. With `notify` the client is emailed and told in the app.
     */
    refundByHand: async (bookingId: string, input: RefundByHandRequest, adminId: string): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const target = await refundTargetOf(booking);
      if (!target) throw new BookingProblem(409, "not_refundable", "This booking has nothing paid to refund.");
      const clean = cleanByHand(input);
      if (input.replaces) {
        const stuck = target.rows.find((row) => row.id === input.replaces && !row.by_hand && row.status === "pending");
        if (!stuck || !target.payment) throw new BookingProblem(409, "not_on_its_way", "That refund isn't on its way any more. Reload the page.");
        if (input.amountPaise !== stuck.amount_paise) throw new BookingProblem(400, "bad_amount", "A refund on its way is marked done in full.");
        // Given up at the gateway, and owed instead: settled just below.
        const [given] = await db.update<RefundRow>(`refunds?id=eq.${q(stuck.id)}&status=eq.pending`, { status: "failed", replaced_by_hand: true });
        if (!given) throw new BookingProblem(409, "not_on_its_way", "That refund isn't on its way any more. Reload the page.");
        const fresh = await paymentRefunds(target.payment);
        await setOwed(target.payment, fresh.owed, Math.min(fresh.sums.canRefundPaise, fresh.sums.owedPaise + stuck.amount_paise), fresh.owed?.reason || stuck.reason || "owner_refund");
        target.rows = (await paymentRefunds(target.payment)).rows;
      }
      const sums = refundSums(target.paidPaise, countsOf(target.rows));
      if (input.amountPaise > sums.canRefundPaise) throw new BookingProblem(400, "too_much", "That's more than what's left to refund.");
      const owed = target.rows.find((row) => row.status === "owed") ?? null;
      const part = owedPartOf(sums.owedPaise, input.amountPaise);
      const byName = await adminName(adminId);
      if (owed && target.payment) await setOwed(target.payment, owed, owed.amount_paise - part, owed.reason);
      try {
        await db.insert("refunds", {
          payment_id: target.payment?.id ?? null,
          booking_id: booking.id,
          amount_paise: input.amountPaise,
          status: "processed",
          reason: owed && part > 0 ? owed.reason : "owner_refund",
          by_hand: true,
          ...clean,
          owed_paise: part,
          by_user: adminId,
          by_name: byName,
        });
      } catch (error) {
        if (owed && target.payment) await setOwed(target.payment, (await paymentRefunds(target.payment)).owed, owed.amount_paise, owed.reason).catch(() => undefined);
        throw refundProblem(error);
      }
      if (target.payment) await syncPayment(target.payment);
      const line = refundLine({ amountPaise: input.amountPaise, day: clean.refunded_on, via: clean.via, reference: clean.reference }, byName);
      if (!(await settleBooking(booking, await targetSums(booking, target.payment), "refund_by_hand", line))) await noteOn(booking.id, "refund_by_hand", line);
      if (input.notify) await tellRefundSent(booking, { amountPaise: input.amountPaise, day: clean.refunded_on, via: clean.via, reference: clean.reference, note: clean.note });
      return publicById(booking.id);
    },

    /**
     * An owner records a refund of a plan or credit pack sent by hand (paid
     * online or directly; a gift has nothing to refund). With `cancelPlan` it
     * ends now (unused credits can't be booked; booked sessions stay). Both go
     * in its history. With `notify` the client is emailed and told in the app.
     */
    refundPlanByHand: async (subscriptionId: string, input: RefundByHandRequest, adminId: string): Promise<void> => {
      const [plan] = await db.select<RefundedPlanRow>(`client_subscriptions?select=id,email,contact_name,locale,snapshot,status,paid_by,amount_paise&id=eq.${q(subscriptionId)}`);
      if (!plan) throw new BookingProblem(404, "not_found", "No such plan.");
      if (plan.paid_by === "free" || plan.amount_paise <= 0) throw new BookingProblem(409, "not_refundable", "This plan was a gift: nothing was paid.");
      const clean = cleanByHand(input);
      const sums = refundSums(plan.amount_paise, countsOf(await refundsOf(`subscription_id=eq.${q(plan.id)}`)));
      if (input.amountPaise > sums.canRefundPaise) throw new BookingProblem(400, "too_much", "That's more than what's left to refund.");
      const byName = await adminName(adminId);
      try {
        await db.insert("refunds", { subscription_id: plan.id, amount_paise: input.amountPaise, status: "processed", reason: "plan_refund", by_hand: true, ...clean, by_user: adminId, by_name: byName });
      } catch (error) {
        throw refundProblem(error);
      }
      const line = refundLine({ amountPaise: input.amountPaise, day: clean.refunded_on, via: clean.via, reference: clean.reference }, null);
      await db.insert("subscription_events", { subscription_id: plan.id, kind: "refunded", note: [line, clean.note].filter(Boolean).join(" · ").slice(0, 500), by_user: adminId, by_name: byName });
      let cancelled = false;
      if (input.cancelPlan && plan.status === "active") {
        const ended = await db.update(`client_subscriptions?id=eq.${q(plan.id)}&status=eq.active`, { status: "cancelled", cancelled_at: iso(now()) });
        if (ended.length > 0) {
          cancelled = true;
          await db.insert("subscription_events", { subscription_id: plan.id, kind: "cancelled", note: "Ended with a refund.", by_user: adminId, by_name: byName });
        }
      }
      if (input.notify) await tellPlanRefundSent(plan, { amountPaise: input.amountPaise, day: clean.refunded_on, via: clean.via, reference: clean.reference, note: clean.note }, cancelled);
    },

    /**
     * An owner corrects a refund sent by hand: the amount (never more than can
     * go back; lowering one that settled a refund owed puts the difference
     * back on it), how, the reference, the day or the note. The history (the
     * booking's or the plan's) says what changed and who changed it. The client
     * is emailed the refund as it is now only when `notify`.
     */
    editRefundByHand: async (refundId: string, input: RefundByHandEdit, adminId: string): Promise<void> => {
      const { row, target } = await byHandRefund(refundId);
      const clean = cleanByHand(input);
      const sums = refundSums(target.paidPaise, countsOf(target.rows));
      if (input.amountPaise > maxEditPaise(sums, row.amount_paise)) throw new BookingProblem(400, "too_much", "That's more than what's left to refund.");
      const owed = target.rows.find((item) => item.status === "owed") ?? null;
      const next = target.payment ? owedAfterEdit(row.owed_paise, sums.owedPaise, input.amountPaise) : { ownOwedPaise: 0, owedPaise: 0 };
      // Money owed shrinks before the refund grows (and grows after it shrinks), so the total never passes what was paid.
      if (target.payment && next.owedPaise < sums.owedPaise) await setOwed(target.payment, owed, next.owedPaise, owed?.reason || row.reason);
      try {
        await db.update(`refunds?id=eq.${q(row.id)}`, { amount_paise: input.amountPaise, owed_paise: next.ownOwedPaise, ...clean });
      } catch (error) {
        if (target.payment && next.owedPaise < sums.owedPaise) await setOwed(target.payment, (await paymentRefunds(target.payment)).owed, sums.owedPaise, owed?.reason || row.reason).catch(() => undefined);
        throw refundProblem(error);
      }
      if (target.payment && next.owedPaise > sums.owedPaise) await setOwed(target.payment, owed, next.owedPaise, owed?.reason || row.reason);
      if (target.payment) await syncPayment(target.payment);
      const byName = await adminName(adminId);
      const after = { amountPaise: input.amountPaise, day: clean.refunded_on, via: clean.via, reference: clean.reference, note: clean.note };
      const line = refundChanges({ amountPaise: row.amount_paise, day: row.refunded_on ?? clean.refunded_on, via: row.via, reference: row.reference, note: row.note }, after, byName);
      if (target.booking) {
        if (!(await settleBooking(target.booking, await targetSums(target.booking, target.payment), "refund_by_hand_changed", line))) await noteOn(target.booking.id, "refund_by_hand_changed", line);
        if (input.notify) await tellRefundSent(target.booking, after);
      } else if (target.plan) {
        await db.insert("subscription_events", { subscription_id: target.plan.id, kind: "refund_changed", note: line, by_user: adminId, by_name: byName });
        if (input.notify) await tellPlanRefundSent(target.plan, after, target.plan.status === "cancelled");
      }
    },

    /**
     * An owner removes a refund sent by hand (recorded by mistake). What it
     * settled of a refund owed is owed again (a booking refunded waits for its
     * refund again). Noted in the history; the client isn't told.
     */
    removeRefundByHand: async (refundId: string, adminId: string): Promise<void> => {
      const { row, target } = await byHandRefund(refundId);
      const sums = refundSums(target.paidPaise, countsOf(target.rows));
      const owed = target.rows.find((item) => item.status === "owed") ?? null;
      const next = target.payment ? owedAfterEdit(row.owed_paise, sums.owedPaise, 0) : { ownOwedPaise: 0, owedPaise: 0 };
      await db.remove(`refunds?id=eq.${q(row.id)}`);
      if (target.payment && next.owedPaise > sums.owedPaise) await setOwed(target.payment, owed, next.owedPaise, owed?.reason || row.reason);
      if (target.payment) await syncPayment(target.payment);
      const byName = await adminName(adminId);
      const line = refundLine({ amountPaise: row.amount_paise, day: row.refunded_on ?? istDate(now()), via: row.via, reference: row.reference }, byName);
      if (target.booking) {
        if (!(await settleBooking(target.booking, await targetSums(target.booking, target.payment), "refund_by_hand_removed", line))) await noteOn(target.booking.id, "refund_by_hand_removed", line);
      } else if (target.plan) {
        await db.insert("subscription_events", { subscription_id: target.plan.id, kind: "refund_removed", note: line, by_user: adminId, by_name: byName });
      }
    },

    /**
     * A refund still to send by hand that isn't owed after all (the client took
     * another time or a credit instead), with why. Noted in the booking's
     * history; a booking waiting for that refund is then cancelled (or
     * refunded, when part went back). The client isn't told.
     */
    notOwed: async (refundId: string, input: NotOwedRequest, adminId: string): Promise<void> => {
      const [row] = await db.select<RefundRow>(`refunds?select=*&id=eq.${q(refundId)}&status=eq.owed`);
      if (!row?.payment_id || !row.booking_id) throw new BookingProblem(404, "not_found", "That refund isn't owed any more. Reload the page.");
      const booking = await bookingById(row.booking_id);
      const [payment] = await db.select<PaymentRow>(`payments?select=*&id=eq.${q(row.payment_id)}`);
      if (!booking || !payment) throw new BookingProblem(404, "not_found", "No such booking.");
      await db.remove(`refunds?id=eq.${q(row.id)}&status=eq.owed`);
      const byName = await adminName(adminId);
      const line = [formatAmount(row.amount_paise, "en"), input.note.trim().slice(0, 300), byName ? `by ${byName}` : null].filter(Boolean).join(" · ");
      if (!(await settleBooking(booking, (await paymentRefunds(payment)).sums, "refund_not_owed", line))) await noteOn(booking.id, "refund_not_owed", line);
    },

    /**
     * The team adds a client by hand (Add client): name and email, and what
     * else they know (WhatsApp number, language, gender, birth details). They
     * get their account and profile (made now, nobody emailed; someone who
     * already made one keeps theirs, its empty fields filled). An email that's
     * already a client (added, booked, or given a plan) is refused with
     * `already_client`, so the dashboard opens them instead. The note becomes
     * a team note on the client; `notify` emails them a welcome with a Sign in
     * button.
     */
    addClient: async (input: AddClientRequest, adminId: string): Promise<{ email: string }> => {
      const email = input.email.trim().toLowerCase();
      const name = input.name.trim().slice(0, 80);
      const [saved] = await db.select<{ id: string }>(`profiles?select=id&email=eq.${q(email)}&added_at=not.is.null`);
      // Their own unpaid attempts on the website don't make someone a client; the team's payment links do.
      const booked = (await db.select<{ status: BookingStatus; made_by: string | null }>(`bookings?select=status,made_by&contact_email=eq.${q(email)}`)).some(
        (row) => !(row.status === "held" || row.status === "expired") || row.made_by !== null,
      );
      const [planned] = await db.select<{ id: string }>(`client_subscriptions?select=id&email=eq.${q(email)}&limit=1`);
      if (saved || booked || planned) throw new BookingProblem(409, "already_client", "This email is already a client.");
      await accounts.ensure({ email, name, phone: input.phone, locale: input.locale, gender: input.gender ?? null, birth: input.birth ?? null }, adminId, { mark: "always" });
      const note = input.note?.trim();
      if (note) await db.insert("team_notes", { client_email: email, body: note.slice(0, 4000), updated_by: adminId });
      if (input.notify) await send(email, clientAddedEmail({ name, email, locale: input.locale }, env.siteUrl), `client-added-${email}`);
      return { email };
    },

    /**
     * An owner corrects a client's contact details (name, WhatsApp number,
     * the language of their emails): on every booking of theirs and on their
     * profile, their one record, which they see on their account page too (a
     * client with neither bookings nor an account, only a plan, gets an
     * account). A new email moves the bookings to it - into that email's
     * account if it has one, else they wait for it to sign in - and their
     * plans, the team's notes, their marketing subscription, tags and Loyal
     * with them. An account nobody signed in to yet moves to the new email (or
     * goes, if that email has its own); a client's own sign-in email is never
     * changed. Each booking's history notes it; nobody is emailed.
     */
    updateClient: async (input: UpdateClientRequest, adminId: string): Promise<{ email: string; bookings: number }> => {
      const from = input.email.trim().toLowerCase();
      const to = (input.newEmail ?? from).trim().toLowerCase();
      const found = await db.select<{ id: string }>(`bookings?select=id&contact_email=eq.${q(from)}`);
      const account = await accounts.profileOf(from);
      const plans = await db.select<{ id: string }>(`client_subscriptions?select=id&email=eq.${q(from)}`);
      if (found.length === 0 && !account && plans.length === 0) throw new BookingProblem(404, "not_found", "No client with this email.");
      const details = { name: input.name.trim(), phone: input.phone, locale: input.locale };
      // Their account under the email they'll have from now on.
      const record = to === from ? account : await accounts.moveTo(account, to);

      const patch: Record<string, string | null> = { contact_name: details.name, contact_phone: details.phone, locale: details.locale };
      if (to !== from) {
        patch.contact_email = to;
        patch.user_id = record?.id ?? null;
      }
      const updated = found.length > 0 ? await db.update<BookingRow>(`bookings?contact_email=eq.${q(from)}`, patch) : [];

      if (record) await accounts.correct(record.id, details);
      else if (found.length === 0) await saveClient({ email: to, ...details }, adminId);
      if (to !== from) {
        await db.update(`client_subscriptions?email=eq.${q(from)}`, { email: to });
        await db.update(`team_notes?client_email=eq.${q(from)}`, { client_email: to });
        await marketing.moveClient(from, to);
      }
      for (const booking of updated) {
        await db.insert("booking_events", { booking_id: booking.id, kind: "contact_updated", from_status: booking.status, to_status: booking.status });
      }
      return { email: to, bookings: updated.length };
    },

    /**
     * Tells the client that Siddhesh shared notes from their session (the
     * note and files are already saved from the dashboard): an email with a
     * link to their account, and the time recorded. Each share sends again,
     * as the notes may have changed.
     */
    /**
     * Emails the client their session notes: the note as written, with the
     * files attached. The files are never stored; only their names and sizes
     * are added to the note's list (`session_notes.files`).
     */
    shareNotes: async (bookingId: string, files: NoteAttachment[]): Promise<{ sharedAt: string; files: SentFile[] }> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const [note] = await db.select<{ body: string }>(`session_notes?select=body&booking_id=eq.${q(bookingId)}`);
      if (!note) throw new BookingProblem(409, "no_notes", "Write a note first.");
      if (!note.body.trim() && files.length === 0) throw new BookingProblem(409, "no_notes", "Write a note or add a file first.");
      const email = sessionNotesEmail({ ...(await context(booking)), note: note.body, files: files.map((file) => file.name) });
      const attachments = files.map((file) => ({ name: file.name, content: toBase64(file.bytes) }));
      const sent = await sendEmail(env, fetcher, booking.contact_email, email, `notes-${booking.id}-${now()}`, { attachments });
      if (!sent) throw new BookingProblem(502, "email_failed", "The email couldn't be sent. Please try again.");
      const sharedAt = iso(now());
      const list = await db.rpc<SentFileRow[] | null>("mark_session_notes_shared", {
        p_booking: bookingId,
        p_files: files.map((file) => ({ name: file.name, size: file.bytes.length, sent_at: sharedAt })),
      });
      await notifyClient(booking, "notes");
      return { sharedAt, files: (list ?? []).map((row) => ({ name: row.name, size: row.size, sentAt: row.sent_at })) };
    },

    /**
     * Google's side of the dates the Calendar page shows: the booking
     * calendar's own events (busy, "Available", busy events made in the
     * dashboard; sessions and requests are drawn from the bookings), and the
     * other calendars' busy times. The team sees "Busy" without titles or links.
     */
    calendarLayer: async (from: number, to: number, owner: boolean): Promise<CalendarGoogleResponse> => {
      const none = { ok: true as const, connected: false, email: null, blocks: [], unavailable: false, syncedAt: null };
      if (!google.configured) return none;
      const status = await google.status();
      if (!status.connected) return none;
      const settings = await calendarSettings();
      try {
        const [events, others] = await Promise.all([
          google.events(from, to),
          google.freeBusy(settings.extra_calendars, from, to).catch(() => new Map<string, BusyInterval[] | null>()),
        ]);
        const blocks: GoogleBlock[] = [
          ...events.filter((block) => block.kind !== "session" && block.kind !== "request"),
          ...[...others.values()].flatMap((busy, index) =>
            (busy ?? []).map((interval, n) => ({
              id: `other-${index}-${n}`,
              title: null,
              start: iso(interval.start),
              end: iso(interval.end),
              allDay: false,
              kind: "busy" as const,
              bookingId: null,
              link: null,
              source: "other" as const,
            })),
          ),
        ];
        return {
          ok: true,
          connected: true,
          email: owner ? status.email : null,
          blocks: owner ? blocks : blocks.map((block) => ({ ...block, title: block.kind === "available" ? block.title : null, link: null })),
          unavailable: false,
          syncedAt: settings.synced_at,
        };
      } catch (error) {
        console.error("Google Calendar not read for the calendar page", error);
        return { ...none, connected: true, email: owner ? status.email : null, unavailable: true, syncedAt: settings.synced_at };
      }
    },

    /** The calendar settings, with whether the booking account can see each other calendar. */
    calendarSettings: async (): Promise<CalendarSettings> => {
      const settings = await calendarSettings();
      let access = new Map<string, BusyInterval[] | null>();
      if (settings.extra_calendars.length > 0 && google.configured && (await google.connected())) {
        access = await google.freeBusy(settings.extra_calendars, now(), now() + 1440 * MINUTE).catch(() => new Map());
      }
      return {
        alsoInvite: settings.also_invite,
        calendars: settings.extra_calendars.map((id) => ({ id, access: !access.has(id) ? "unknown" : access.get(id) ? "ok" : "no_access" })),
        syncedAt: settings.synced_at,
        syncError: settings.sync_error,
      };
    },

    /** Saves who else is invited to every session, and which other calendars are read for busy times. */
    saveCalendarSettings: async (input: CalendarSettingsRequest) => {
      const clean = (list: string[]) => [...new Set(list.map((item) => item.trim().toLowerCase()).filter(Boolean))];
      await db.upsert("calendar_settings", { id: true, also_invite: clean(input.alsoInvite), extra_calendars: clean(input.calendars), updated_at: iso(now()) });
    },

    /** A busy event made from the dashboard's calendar, written to the booking Google Calendar. */
    addBusyEvent: async (title: string, startsAt: string, endsAt: string): Promise<GoogleBlock> => {
      if (!google.configured || !(await google.connected())) throw new BookingProblem(409, "not_connected", "Connect Google Calendar first.");
      try {
        return await google.createBusyEvent({ summary: title, start: startsAt, end: endsAt });
      } catch (error) {
        console.error("busy event failed", error);
        throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't save the event. Try again.");
      }
    },

    /** A new title or time for a busy event made from the dashboard (only those: other events are changed in Google Calendar). */
    updateBusyEvent: async (eventId: string, title: string, startsAt: string, endsAt: string): Promise<GoogleBlock> => {
      if (!google.configured || !(await google.connected())) throw new BookingProblem(409, "not_connected", "Connect Google Calendar first.");
      const event = await google.event(eventId);
      if (!event || event.status === "cancelled") throw new BookingProblem(404, "not_found", "This event isn't in Google Calendar any more.");
      if (kindOf(event) !== "own") throw new BookingProblem(403, "not_own", "Change this event in Google Calendar.");
      try {
        return await google.updateBusyEvent(eventId, { summary: title, start: startsAt, end: endsAt });
      } catch (error) {
        console.error("busy event not changed", error);
        throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't save the change. Try again.");
      }
    },

    /** Removes a busy event made from the dashboard (only those: other events are changed in Google Calendar). */
    removeBusyEvent: async (eventId: string) => {
      if (!google.configured || !(await google.connected())) throw new BookingProblem(409, "not_connected", "Connect Google Calendar first.");
      const event = await google.event(eventId);
      if (!event || event.status === "cancelled") return;
      if (kindOf(event) !== "own") throw new BookingProblem(403, "not_own", "Change this event in Google Calendar.");
      await google.deleteEvent(eventId, false);
    },

    /**
     * What Siddhesh chose for a session changed in Google Calendar:
     * - `accept` (moved there): the session moves to that time (checked
     *   against confirmed sessions); the client is emailed the new time;
     * - `restore`: the event goes back to the session's time, or is made
     *   again with a new Meet (the client is emailed the new link);
     * - `dismiss`: the flag goes, nothing else changes.
     */
    resolveCalendarFlag: async (bookingId: string, action: CalendarFlagAction): Promise<PublicBooking> => {
      const booking = await bookingById(bookingId);
      if (!booking) throw new BookingProblem(404, "not_found", "No such booking.");
      const flag = booking.calendar_flag;
      if (!flag) throw new BookingProblem(409, "no_flag", "This session wasn't changed in Google Calendar.");
      const clear = () => db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}`, { calendar_flag: null });
      if (action === "dismiss") {
        await clear();
        return publicById(booking.id);
      }
      if (booking.status !== "confirmed") throw new BookingProblem(409, "not_confirmed", "Only a confirmed session can be changed.");

      if (action === "accept") {
        if (flag.kind !== "moved") throw new BookingProblem(400, "bad_request", "The event was deleted; there's no new time to move to.");
        const start = Date.parse(flag.startsAt);
        const end = start + durationOf(booking);
        if (start <= now()) throw new BookingProblem(409, "in_past", "That time has passed.");
        if (await confirmedIn(booking.id, start, end + gapOf(booking))) {
          throw new BookingProblem(409, "time_taken", "Another session is already confirmed at this time.");
        }
        let moved: BookingRow | null;
        try {
          moved = await move(booking, ["confirmed"], "confirmed", "rescheduled", { note: booking.starts_at, patch: { starts_at: iso(start), ends_at: iso(end) } });
        } catch (error) {
          if (error instanceof DbError && error.code === OVERLAP) throw new BookingProblem(409, "time_taken", "Another session was just confirmed at this time.");
          throw error;
        }
        if (!moved) throw new BookingProblem(409, "not_confirmed", "This booking just changed. Please reload.");
        // The event keeps the session's length (it may have been stretched in Google).
        if (booking.calendar_event_id && Date.parse(flag.endsAt) !== end) {
          await google.moveEvent(booking.calendar_event_id, iso(start), iso(end)).catch((error: unknown) => console.error("calendar event not resized", error));
        }
        await clear();
        await send(moved.contact_email, bookingMovedEmail({ ...(await context(moved)), previous: booking.starts_at }), `moved-${moved.id}-${start}`);
        await notifyClient(moved, "moved");
        return publicById(moved.id);
      }

      if (flag.kind === "moved" && booking.calendar_event_id) {
        try {
          await google.moveEvent(booking.calendar_event_id, booking.starts_at, booking.ends_at);
        } catch (error) {
          console.error("calendar event not put back", error);
          throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't move the event back. Try again.");
        }
        await clear();
        return publicById(booking.id);
      }
      // Deleted in Google: made again (with a new Meet; Google invites everyone again).
      let event: Awaited<ReturnType<typeof meetEventFor>>;
      try {
        event = await meetEventFor(booking, Date.parse(booking.starts_at), Date.parse(booking.ends_at), `${booking.id}-${now()}`);
      } catch (error) {
        console.error("calendar event not made again", error);
        throw new BookingProblem(502, "calendar_failed", "Google Calendar couldn't make the event. Try again.");
      }
      const [updated] = await db.update<BookingRow>(`bookings?id=eq.${q(booking.id)}`, {
        calendar_event_id: event.eventId,
        calendar_flag: null,
        ...(event.meetUrl ? { meet_url: event.meetUrl } : {}),
      });
      if (updated && event.meetUrl && event.meetUrl !== booking.meet_url) {
        await noteOn(booking.id, "meet_added");
        await send(updated.contact_email, meetLinkEmail(await context(updated)), `meet-${updated.id}-${now()}`);
        await notifyClient(updated, "meet");
      }
      return publicById(booking.id);
    },

    /**
     * The scheduled sweep: frees lapsed holds, declines bookings not confirmed
     * in time (their payments are released), completes finished sessions,
     * reads Google Calendar's changes (flags sessions moved or deleted there,
     * keeps the requests' grey events), gives sessions without a meeting link
     * a Google Meet (the client is emailed it), then emails reminders and review
     * requests, and the next batch of any campaign going out, and on Monday
     * mornings Insights' email to owners. Once a day it rebuilds the website,
     * and it tells IndexNow about each new production build's fresh pages.
     */
    sweep: async (): Promise<SweepResponse> => {
      const expired = await db.rpc<number>("expire_stale_holds");
      const due = await db.select<BookingRow>(`bookings?select=*&status=eq.awaiting_approval&confirm_by=lt.${q(iso(now()))}`);
      let declined = 0;
      for (const booking of due) {
        const moved = await move(booking, ["awaiting_approval"], "declined", "auto_declined");
        if (!moved) continue;
        declined += 1;
        const refundPaise = await giveBack(booking, "declined");
        await send(booking.contact_email, bookingDeclinedEmail({ ...(await context(booking)), late: true, refundPaise }), `declined-${booking.id}`);
        await notifyClient(booking, "declined");
      }
      const completed = await db.rpc<number>("complete_past_bookings");
      const calendarFlags = await syncCalendar();
      await syncRequestEvents();
      const meetLinks = await fillMissingMeets();
      const reminded = await sendReminders();
      const reviewsAsked = await askForReviews();
      const campaignEmails = await marketing.sendDue();
      const planNotices = await sendPlanNotices();
      const paymentFollowups = await sendPaymentFollowups();
      // Insights' Monday email to owners (Monday from 8:00 IST, once a week each).
      const weeklyEmails = await weekly.sendDue();
      // Insights' urgent pushes (failing payments, expiring requests, no bookings), each once.
      const urgentPushes = await urgent.sendDue();
      // Insights: yesterday's visitor hashes go, old days become months (docs/dashboard/SKILL.md → Insights).
      await db.rpc("tidy_insights").catch((error: unknown) => console.error("insights not tidied", error));
      // Search engines: the site rebuilt once a day (00:05 IST) and each new production build's fresh pages sent to IndexNow.
      const site = await siteRefresh.runDue();
      // For outside monitoring (`GET /api/health/deep`): the sweep finished. Never stops the sweep's answer.
      await db.upsert("job_heartbeats", { name: SWEEP_HEARTBEAT, ran_at: iso(now()) }).catch((error: unknown) => console.error("sweep heartbeat not written", error));
      return { ok: true, expired, declined, completed, calendarFlags, meetLinks, reminded, reviewsAsked, campaignEmails, planNotices, paymentFollowups, weeklyEmails, urgentPushes, siteRebuilt: site.rebuilt, indexNow: site.indexNow };
    },
  };
};

export type BookingService = ReturnType<typeof createBookingService>;
