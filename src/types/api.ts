/**
 * Types shared by the website and the backend (`supabase/functions/`).
 *
 * The backend imports this file directly, so it must stay self-contained:
 * types only, no `@/` paths; the only imports are the (also self-contained)
 * database, offer and service types, by relative path.
 */
import type { BookingPaidBy, BookingStatus, DirectPaymentMethod, PaymentStatus, RefundVia } from "./database.ts";
import type { OfferQuote, PublicOffer } from "./offers.ts";
import type { BookingAsks, ComboFormItem } from "./service.ts";
import type { PlanLine, PlanValidity, PlanWords } from "./subscription.ts";

/** Response of `GET /api/health`. */
export type HealthResponse = {
  ok: true;
  service: "vidhilikhit-api";
  /** Where the backend is running, e.g. "supabase-edge" or "node". */
  runtime: string;
  /** Server time, ISO 8601. */
  time: string;
};

/**
 * `GET /api/health/deep`, watched by UptimeRobot: 200 with `ok: true`, or 503 with `ok: false`.
 * `sweep`: `not_started` when the sweep has never run (no pg_cron, e.g. test), `late` when it last ran over 15 minutes ago.
 */
export type DeepHealthResponse = {
  ok: boolean;
  service: "vidhilikhit-api";
  /** Server time, ISO 8601. */
  time: string;
  checks: {
    database: "ok" | "down" | "not_configured";
    sweep: "ok" | "late" | "not_started" | "unknown";
  };
  /** When the sweep last finished, ISO 8601; null when unknown or never. */
  sweepRanAt: string | null;
};

/** Error body returned by every backend route on failure. */
export type ApiErrorBody = {
  ok: false;
  error: {
    /** Stable machine-readable code, e.g. "not_found". */
    code: string;
    /** Human-readable explanation (English). */
    message: string;
  };
};

/**
 * Response of `POST /api/account/welcome` (called after signing in, with the
 * visitor's session). `sent` is false when the welcome already went out, or
 * their email isn't verified yet.
 */
export type WelcomeResponse = {
  ok: true;
  sent: boolean;
};

/** One day's open start times in `GET /api/bookings/availability`. */
export type AvailabilityDay = {
  /** IST date, "YYYY-MM-DD". */
  date: string;
  /** Start times, ISO 8601 (UTC). */
  slots: string[];
};

/** Response of `GET /api/bookings/availability?service=<slug>`: today and the next 30 days. */
export type AvailabilityResponse = {
  ok: true;
  service: string;
  days: AvailabilityDay[];
  /**
   * The form besides the built-in one, as published now: a combo's own, or a
   * single consultation's extra questions (empty for none). The booking page
   * shows it, so it never sends answers to an older one.
   */
  form?: ComboFormItem[];
};

/** Birth details as JSON, the same shape as `profiles.birth_details`. */
export type BirthJson = {
  name: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", 24-hour. */
  time: string;
  place: { name: string; latitude: number; longitude: number; timeZone: string };
};

/**
 * What the booking form sends besides contact details, depending on the
 * consultation (`ServiceConfig.asks`): the client's birth details, a
 * partner's (Match Making), a property address (Vastu) and/or a question.
 */
export type BookingDetailsInput = {
  birth?: BirthJson;
  partner?: BirthJson;
  address?: string;
  question?: string;
  /** A combo's form, or a single consultation's extra questions: the answers by field id (dates "YYYY-MM-DD", times "HH:MM", text, or a place). */
  answers?: Record<string, unknown>;
};

/** Body of `POST /api/bookings/order`: holds the time and creates the payment gateway's order. */
export type CreateOrderRequest = {
  service: string;
  /** One of the times from availability, ISO 8601. */
  startsAt: string;
  /** Language for the client's emails. */
  locale: "en" | "hi" | "mr";
  contact: {
    name: string;
    email: string;
    /** International form, "+919876543210". */
    phone: string;
  };
  details: BookingDetailsInput;
  /** They ticked "Send me offers and festival greetings": subscribes their email to marketing emails. */
  marketing?: boolean;
  /** A code typed when paying (or filled in by a link). */
  code?: string;
  /**
   * The total the client was shown (the quote's `payPaise`). When the price
   * changed since (an offer ended or ran out), the order is refused with
   * `price_changed` and the page shows the new one first.
   */
  expectPaise?: number;
  /** Where the client came from this visit (`trafficSource`, src/lib/insights/visits.ts), for Insights. */
  source?: string;
  /** The website visit it was made in (Insights → Tracking: anonymous visitor and visit IDs, `journeyFields()`). */
  visitor?: string;
  visit?: string;
};

/** Body of `POST /api/bookings/quote`: a consultation's price for this client, with their code. */
export type QuoteRequest = {
  service: string;
  /** Lets offers for new clients, Loyal clients, a tag or hand-picked clients apply, and finds a plan credit covering it. */
  email?: string;
  code?: string;
  /** The chosen time, so a plan credit is only offered when it falls inside the plan's window. */
  startsAt?: string;
};

/** Response of `POST /api/bookings/quote`. */
/**
 * Response of `POST /api/bookings/quote`. `gateway`: the gateway the order
 * would be paid with (the pay step names it, with its logo), when there's
 * something to pay and online payments are on.
 */
export type QuoteResponse = { ok: true; gateway?: PaymentProviderId } & OfferQuote;

/** Response of `GET /api/offers`: the sales running now (and codes in the banner). */
export type LiveOffersResponse = { ok: true; offers: PublicOffer[] };

/**
 * A plan as the website shows it publicly (`GET /api/plans`): only plans
 * Siddhesh marked "On the website" (shown, active, not archived). No payment
 * yet - clients enquire on WhatsApp and Siddhesh assigns it by hand.
 */
export type PublicPlan = {
  id: string;
  /** Words in English, optionally Hindi and Marathi ({ en, hi?, mr? }). */
  name: PlanWords;
  description: PlanWords | null;
  ribbon: PlanWords | null;
  pricePaise: number;
  /** Its credits at today's prices (crossed out above the price when higher); null when no line has a known price. */
  worthPaise: number | null;
  validity: PlanValidity;
  lines: PlanLine[];
  /** A public sale running on this plan now (its name and what it takes off the price), or null. */
  offer: { label: string; offPaise: number } | null;
};

/** Response of `GET /api/plans`: the plans shown on the website, in order. */
export type PublicPlansResponse = { ok: true; plans: PublicPlan[] };

/** Body of `POST /api/plans/order`: buy a plan online (guest by email, like a booking). */
export type PlanOrderRequest = {
  planId: string;
  /** Language for the buyer's emails. */
  locale: "en" | "hi" | "mr";
  contact: { name: string; email: string; phone: string };
  /** They ticked "Send me offers and festival greetings". */
  marketing?: boolean;
  /** The price the client was shown (the plan's price after any sale); refused with `price_changed` when it moved. */
  expectPaise?: number;
  /** The website visit it was bought in (Insights → Tracking). */
  visitor?: string;
  visit?: string;
};

/** Response of `POST /api/plans/order`: the gateway order to pay for the plan. */
export type PlanOrderResponse = {
  ok: true;
  /** Our `plan_orders` id, used to verify and to poll the purchase. */
  orderId: string;
  checkout: CheckoutSession;
  amountPaise: number;
  currency: "INR";
};

/** Body of `POST /api/plans/verify`: the payment window's result for a plan order. */
export type PlanVerifyRequest = { orderId: string; result: Record<string, string> };

/** Response of `POST /api/plans/verify` and `GET /api/plans/order/:id`: the purchase's state. */
export type PlanOrderStatusResponse = {
  ok: true;
  /** `paid`: the plan is active on the email. `pending`: still paying. `failed`: the last attempt failed (they can try again). */
  state: "paid" | "failed" | "pending";
  /** The plan's name in the buyer's language. */
  plan: string;
  email: string;
};

/**
 * Response of `POST /api/bookings/order` when an offer made it free: no
 * payment, the request goes straight to Siddhesh (the status page shows it).
 */
export type FreeRequestResponse = {
  ok: true;
  free: true;
  bookingId: string;
  reference: string;
  amountPaise: 0;
};

/** The payment gateways the site can use (`docs/booking-payments/SKILL.md` → Payment providers). */
export type PaymentProviderId = "razorpay" | "cashfree" | "phonepe";

/** A payment gateway as the dashboard's Settings shows it. */
export type PaymentGatewayInfo = {
  id: PaymentProviderId;
  /** Its keys are set on the backend. */
  configured: boolean;
  /** Holds the client's money until Siddhesh confirms (Razorpay); otherwise it charges at once and refunds requests he doesn't take. */
  canHold: boolean;
  /** Live keys (real money), not test keys. */
  live: boolean;
};

/** Response of `GET` and `POST /api/admin/payments/gateway` (owners): the gateway new orders use, who chose it, and every gateway. */
export type PaymentGatewaysResponse = {
  ok: true;
  current: PaymentProviderId;
  changedBy: string | null;
  changedAt: string | null;
  gateways: PaymentGatewayInfo[];
};

/** Body of `POST /api/admin/payments/gateway`: the gateway new orders use from now on. */
export type ChoosePaymentGatewayRequest = { provider: PaymentProviderId };

/** One gateway's health, from a live authenticated probe (`docs/booking-payments/SKILL.md` → Health check). */
export type PaymentHealth = {
  id: PaymentProviderId;
  /** Reachable and its keys were accepted just now. */
  ok: boolean;
  /** Its keys are set at all. */
  configured: boolean;
  /** Live keys (real money), not test keys. */
  live: boolean;
  /** How long the probe took, milliseconds. */
  latencyMs: number;
  /** Why it isn't ok, when it isn't (bad keys, unreachable). */
  message?: string | null;
};

/**
 * Response of `GET /api/admin/payments/health` (owners): every gateway pinged
 * now, and which one new orders use - so Siddhesh can see if the active
 * gateway is down and switch.
 */
export type PaymentsHealthResponse = {
  ok: true;
  current: PaymentProviderId;
  /** When this check ran, ISO 8601. */
  checkedAt: string;
  gateways: PaymentHealth[];
};

/**
 * What the browser needs to open a gateway's payment window for an order
 * (`src/lib/payments/`): which gateway and its order, then what that
 * gateway's window asks for.
 */
export type CheckoutSession =
  | {
      provider: "razorpay";
      orderId: string;
      /** Razorpay's key id (public). */
      publicKey: string;
    }
  | {
      provider: "cashfree";
      orderId: string;
      /** The order's `payment_session_id`. */
      sessionId: string;
      /** Which Cashfree the window talks to: test keys or live ones. */
      mode: "sandbox" | "production";
    }
  | {
      provider: "phonepe";
      /** Our order id at PhonePe (its `merchantOrderId`). */
      orderId: string;
      /** PhonePe's payment page for the order (`redirectUrl`), opened in its iframe. */
      tokenUrl: string;
    };

/** Response of `POST /api/bookings/order`: the booking and the payment window to open. */
export type CreateOrderResponse = {
  ok: true;
  bookingId: string;
  reference: string;
  checkout: CheckoutSession;
  amountPaise: number;
  currency: "INR";
  /** The order is open for paying until then. */
  holdExpiresAt: string;
};

/**
 * Body of `POST /api/bookings/verify`: the payment window's result exactly
 * as the gateway handed it over (Razorpay: order id, payment id, signature;
 * Cashfree: the order id), which the backend checks with that gateway.
 */
export type VerifyPaymentRequest = {
  bookingId: string;
  result: Record<string, string>;
};

/** A booking as its status page and the client see it (no other client's details). */
export type PublicBooking = {
  id: string;
  reference: string;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  amountPaise: number;
  /** Only once confirmed. */
  meetUrl: string | null;
  holdExpiresAt: string | null;
  confirmBy: string | null;
  /**
   * `failureReason`: why the last attempt failed, in the gateway's words (null
   * when none failed). `refundingPaise`: refunds started but not finished,
   * and refunds Siddhesh still has to send by hand (the gateway refused them).
   */
  payment: { status: PaymentStatus; refundedPaise: number; refundingPaise: number; failureReason: string | null } | null;
  /** Online (through the payment gateway), paid to Siddhesh directly, or free. */
  paidBy: BookingPaidBy;
  /** Paid directly (`paidBy` = outside): what Siddhesh has refunded by hand (0 when nothing). */
  directRefundedPaise: number;
  /** The consultation's price before offers (`amountPaise` when none applied). */
  pricePaise: number;
  /** Our offer, as it was when booked ("Diwali offer · DIWALI"), and what it took off. */
  offer: { label: string; discountPaise: number } | null;
  /** An offer at the payment gateway (a bank's or Cashfree's) and what it took off; its name when known. */
  gatewayOffer: { label: string | null; discountPaise: number } | null;
  /** Siddhesh made it in the dashboard and it waits for the client to pay (`holdExpiresAt` is the deadline). */
  payLink: boolean;
  /** A combo: how many consultations the sitting covers (null for a single consultation). */
  consultations: number | null;
  /** Paid with a credit of this plan (its name in the booking's language), else null. */
  plan: string | null;
};

/** Response of `GET /api/bookings/:id/checkout`: the payment window for paying a payment link. */
export type BookingCheckoutResponse = {
  ok: true;
  checkout: CheckoutSession;
  amountPaise: number;
  currency: "INR";
  /** Pay before then. */
  holdExpiresAt: string;
  contact: { name: string; email: string; phone: string };
};

/**
 * Response of `GET /api/bookings/:id/payment`: the booking after asking
 * the gateway how its payment stands (the client's "checking your payment"
 * screen asks every few seconds for up to 3 minutes).
 * - `paid`: the payment went through (held or charged); the booking moved on.
 * - `failed`: the last attempt failed and nothing went through (`booking.payment.failureReason` says why).
 * - `pending`: no answer yet (an attempt in progress, or none made).
 */
export type PaymentCheckResponse = {
  ok: true;
  state: "paid" | "failed" | "pending";
  booking: PublicBooking;
};

/** Response of the booking routes that return one booking. */
export type BookingResponse = {
  ok: true;
  booking: PublicBooking;
};

/** Body of `POST /api/bookings/:id/details`: what the client shared, and their WhatsApp number (international form). */
export type UpdateBookingDetailsRequest = {
  details: BookingDetailsInput;
  phone: string;
};

/** Response of `POST /api/bookings/:id/cancel`: the booking and what goes back to the client. */
export type CancelBookingResponse = {
  ok: true;
  booking: PublicBooking;
  /** `release`: a held payment goes back; `refund`: part or all of a charged one. */
  terms: { kind: "release" | "refund"; percent: number; amountPaise: number };
};

/** Response of the owner's confirm / reschedule / decline routes. */
export type OwnerActionResponse = {
  ok: true;
  booking: PublicBooking;
  /**
   * Confirm and reschedule: the Google Calendar event was made (`added`, with
   * its Meet link) or moved (`moved`), Google isn't connected, or it failed.
   * Adding a meeting link: made in the calendar (`added`) or pasted (`pasted`).
   * Changing it: the calendar event's link changed too (`updated`), or not
   * (`not_connected`, `failed`, or no event: `pasted`).
   */
  calendar?: "added" | "moved" | "not_connected" | "failed" | "pasted" | "updated";
  /**
   * A refund: started at the payment gateway (`started`), or refused there
   * and now a refund to send by hand (`by_hand`; the owners are emailed it).
   */
  refund?: "started" | "by_hand";
};

/**
 * Body of `POST /api/admin/bookings/:id/meet`: a Google Meet link to use;
 * without one, a Meet is made in the connected Google Calendar.
 */
export type AddMeetRequest = {
  url?: string;
};

/** Body of `PUT /api/admin/bookings/:id/meet`: a confirmed session's new meeting link (any https link), and whether to email the client. */
export type ChangeMeetRequest = {
  url: string;
  notify: boolean;
};

/**
 * Body of `POST /api/admin/bookings/:id/confirm`: optionally a different
 * start (confirming at another time: any time that doesn't clash with a
 * confirmed session) and end (another length).
 */
export type ConfirmRequest = {
  startsAt?: string;
  endsAt?: string;
};

/** Body of `POST /api/admin/bookings/:id/details`: what the client shared, corrected or added by the team (missing parts allowed). */
export type TeamDetailsRequest = {
  details: BookingDetailsInput;
};

/** Body of `POST /api/admin/bookings/:id/direct-payment` (owners): how a booking paid directly came, and its reference, set or corrected. */
export type DirectPaymentRequest = DirectPaymentInput;

/**
 * Body of `POST /api/admin/bookings/:id/reschedule`: the confirmed session's
 * new start (any time that doesn't clash with another confirmed session), and
 * optionally a new end (another length; without it the length stays).
 */
export type RescheduleRequest = {
  startsAt: string;
  endsAt?: string;
};

/**
 * How money paid to Siddhesh directly came, and its reference (a UPI
 * transaction id, a bank reference, a receipt number; for invoices). Both may
 * be left out.
 */
export type DirectPaymentInput = {
  method?: DirectPaymentMethod;
  /** Up to 100 characters; "" for none. */
  reference?: string;
};

/**
 * How a booking made in the dashboard is paid: already paid to Siddhesh
 * (UPI, cash…, with its reference), free, or a payment link the client pays
 * online before `payBy` (then it confirms itself).
 */
export type OwnerBookingPayment =
  | ({ kind: "outside"; amountPaise: number } & DirectPaymentInput)
  | { kind: "free" }
  | { kind: "link"; amountPaise: number; payBy: string }
  /** A credit of the client's plan (the one ending soonest that covers it at that time). */
  | { kind: "subscription" };

/** Body of `POST /api/admin/bookings`: a booking Siddhesh (or an admin) makes for a client. */
export type CreateOwnerBookingRequest = {
  service: string;
  /** Any future start, ISO 8601 (a confirmed session can't overlap another). */
  startsAt: string;
  /** Language for the client's emails. */
  locale: "en" | "hi" | "mr";
  contact: {
    name: string;
    email: string;
    /** International form, "+919876543210", or "" when not known. */
    phone: string;
  };
  /** What the consultation asks for, as far as it's known (the client can add the rest later). */
  details: BookingDetailsInput;
  payment: OwnerBookingPayment;
  /** A line for the booking's history: how it was paid, what was agreed. */
  note?: string;
  /** Email the client: the confirmation, or the payment link. */
  notify: boolean;
  /** The WhatsApp ref from the client's message ("VL-7K2QM8"; an older "VL-7K2Q" works too): links the booking to their website visits (Insights → Tracking). */
  websiteRef?: string;
};

/** Response of `POST /api/admin/bookings`. */
export type CreateOwnerBookingResponse = {
  ok: true;
  booking: PublicBooking;
  /** Paid or free: whether the Google Calendar event (with Meet) was made. A payment link waits for the payment. */
  calendar?: "added" | "not_connected" | "failed";
  /** With a website ref: linked to their visits, or no visit had it (the booking is made either way). */
  websiteRef?: "linked" | "not_found";
};

/** Response of `GET /api/admin/bookings/:id/times`: times the booking can move to. */
export type OwnerTimesResponse = {
  ok: true;
  days: AvailabilityDay[];
};

/** Body of `POST /api/admin/bookings/:id/decline`. */
export type DeclineRequest = {
  /** Shown to the client in the email. */
  note?: string;
};

/**
 * Body of `POST /api/admin/bookings/:id/refund` (owners only): money back on
 * a charged online payment.
 * - `cancel`: also cancel the session (a confirmed one still to come); then
 *   `amountPaise` may be 0 (cancelled without a refund).
 * - otherwise the booking stays as it is (a goodwill or part refund) and
 *   `amountPaise` is at least ₹1.
 * Never more than what's left after earlier refunds.
 */
export type RefundRequest = {
  amountPaise: number;
  cancel: boolean;
  /** Shown to the client in the email. */
  note?: string;
  /** Email the client. */
  notify: boolean;
};

/**
 * Body of `POST /api/admin/bookings/:id/refunds` and
 * `POST /api/admin/subscriptions/:id/refunds` (owners only): a refund Siddhesh
 * sent by hand (on the gateway's own dashboard, or by UPI, bank or cash),
 * recorded. It settles any refund still to do first. Never more than what can
 * still go back.
 */
export type RefundByHandRequest = {
  amountPaise: number;
  /** How the money went back (`gateway`: on the gateway's own dashboard). */
  via?: RefundVia;
  /** The gateway's refund or transaction id, a UPI or bank reference (at most 100 characters). */
  reference?: string;
  /** The India date it was sent ("2026-12-15"), today or earlier. */
  refundedOn: string;
  /** Shown to the client in the email. */
  note?: string;
  /** Email the client (and tell their app). */
  notify: boolean;
  /** A gateway refund stuck on its way, done by hand instead (its whole amount). */
  replaces?: string;
  /** A plan or credit pack: end it now too (unused credits can't be booked; booked sessions stay). */
  cancelPlan?: boolean;
};

/** Body of `PATCH /api/admin/refunds/:id` (owners only): a refund done by hand, corrected. The client is emailed only when `notify`. */
export type RefundByHandEdit = Omit<RefundByHandRequest, "replaces" | "cancelPlan">;

/** Body of `POST /api/admin/refunds/:id/not-owed` (owners only): a refund still to do that isn't owed after all, and why. */
export type NotOwedRequest = { note: string };

/**
 * Body of `POST /api/admin/clients` (owners only): a client's contact details,
 * saved on every booking of theirs (found by `email`). `newEmail` corrects a
 * mistyped address: their bookings move to it (into that email's account if
 * it has one, else waiting for it to sign in), and so do the team's notes.
 */
export type UpdateClientRequest = {
  email: string;
  name: string;
  /** International form, or "" when not known. */
  phone: string;
  locale: "en" | "hi" | "mr";
  newEmail?: string;
};

/**
 * Body of `POST /api/admin/clients/new` (owners and the team): a client added
 * by hand. Name and email required; the rest optional. `note` becomes a team
 * note on the client; `notify` emails them a welcome with a Sign in button.
 */
export type AddClientRequest = {
  name: string;
  email: string;
  /** International form, or "" when not known. */
  phone: string;
  locale: "en" | "hi" | "mr";
  gender?: "male" | "female" | null;
  birth?: BirthJson | null;
  note?: string;
  notify: boolean;
};

/** Response of `POST /api/admin/clients/new`: the client's email (lowercase), to open their page. */
export type AddClientResponse = {
  ok: true;
  email: string;
};

/** Response of `POST /api/admin/clients`: the client's email now, and how many bookings changed. */
export type UpdateClientResponse = {
  ok: true;
  email: string;
  bookings: number;
};

/** Body of `POST /api/admin/bookings/:id/notes/share`: how many files are shared with the note. */
/** A file emailed to a client with their session notes; the file itself is never stored, only this. */
export type SentFile = {
  name: string;
  size: number;
  sentAt: string;
};

/**
 * Response of `POST /api/admin/bookings/:id/notes/share` (a form with the
 * files to attach, as `files`): when the client was emailed, and every file
 * emailed so far.
 */
export type ShareNotesResponse = {
  ok: true;
  sharedAt: string;
  files: SentFile[];
};

/** Response of `GET /api/admin/google`. */
export type GoogleStatusResponse = {
  ok: true;
  connected: boolean;
  email: string | null;
  connectedAt: string | null;
};

/** Body of `POST /api/admin/google/connect`: where to come back to afterwards (the account page). */
export type GoogleConnectRequest = {
  returnTo: string;
};

/** Response of `POST /api/admin/google/connect`: Google's consent page. */
export type GoogleConnectResponse = {
  ok: true;
  url: string;
};

/** Response of `POST /api/admin/content/publish`: what went live, and whether the site's rebuild started. */
export type PublishResponse = {
  ok: true;
  publishedAt: string;
  /** Content store keys that changed (empty for a rebuild with nothing new). */
  keys: string[];
  /** `started`: Cloudflare is rebuilding; `not_configured`: no deploy hook yet; `failed`: Cloudflare refused. */
  build: "started" | "not_configured" | "failed";
};

/** Response of `GET /api/admin/content/publish`: whether publishing can rebuild the site. */
export type PublishStatusResponse = {
  ok: true;
  deployHook: boolean;
};

/** Response of `POST /api/cron/sweep`. */
export type SweepResponse = {
  ok: true;
  expired: number;
  declined: number;
  completed: number;
  /** Sessions newly flagged as moved or deleted in Google Calendar. */
  calendarFlags: number;
  /** Confirmed sessions that had no meeting link and got a Google Meet (the client emailed). */
  meetLinks: number;
  /** Reminder emails sent before sessions. */
  reminded: number;
  /** Review requests sent after sessions. */
  reviewsAsked: number;
  /** Marketing emails sent (campaigns going out, within the daily limit). */
  campaignEmails: number;
  /** Subscription expiry emails sent (ending soon, unused-credits nudges, ended). */
  planNotices: number;
  /** "Having trouble paying?" follow-ups sent (Insights → Payments). */
  paymentFollowups: number;
  /** Insights' Monday emails sent to owners (Monday from 8:00 IST). */
  weeklyEmails: number;
  /** Insights' urgent pushes sent (each alert once). */
  urgentPushes: number;
  /** The daily website rebuild started (from 00:05 IST, once a day; docs/seo/SKILL.md → Fresh every day). */
  siteRebuilt: boolean;
  /** Fresh page URLs sent to IndexNow (after a new production build, once each). */
  indexNow: number;
};

/** After `POST /api/admin/insights/weekly-test` (owners): last week's Monday email went to the signed-in owner. */
export type WeeklyTestResponse = { ok: true; to: string };

/** Body of `POST /api/admin/campaigns/:id/send` (owners): when to send it; now when left out. */
export type SendCampaignRequest = { at?: string };

/** After scheduling, sending, stopping or testing a campaign. */
export type CampaignActionResponse = {
  ok: true;
  status: "draft" | "scheduled" | "sending" | "sent" | "cancelled";
  sendAt: string | null;
  /** How many it goes to (its audience, less anyone who unsubscribed or, for everyone and Loyal, never said yes). */
  recipients: number;
};

/** After `POST /api/admin/campaigns/:id/test`: who the test went to (the owner). */
/**
 * Response of `POST /api/admin/campaigns/:id/test`: where it went, the sender
 * it went from (`MARKETING_FROM`), and the email service's id for it (to
 * follow with `GET /api/admin/campaigns/delivery?id=…`).
 */
export type TestCampaignResponse = { ok: true; to: string; from: string; messageId: string | null };

/** What became of an email the service accepted. */
export type DeliveryEventKind = "accepted" | "delivered" | "deferred" | "bounced" | "blocked" | "spam" | "invalid" | "opened" | "error";

/** Response of `GET /api/admin/campaigns/delivery?id=…`: the email service's log for one email, oldest first. */
export type EmailDeliveryResponse = {
  ok: true;
  provider: "brevo" | "resend";
  events: { kind: DeliveryEventKind; reason: string | null; at: string }[];
};

/**
 * Body of `POST /api/marketing/unsubscribe` and `/resubscribe` (the
 * unsubscribe page): the secret from the email's link, and the campaign it
 * came from (counted).
 */
export type SubscriptionRequest = { token: string; campaign?: string };

/** Whether that email now gets marketing emails. */
export type SubscriptionResponse = { ok: true; subscribed: boolean };

/**
 * Body of `POST /api/push/subscribe`: this device's push subscription
 * (`PushSubscription.toJSON()`) and the language it's using (the app's
 * notifications, docs/app/SKILL.md).
 */
export type PushSubscribeRequest = {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  locale: "en" | "hi" | "mr";
};

/** Body of `POST /api/push/unsubscribe`: the device that turns notifications off. */
export type PushUnsubscribeRequest = { endpoint: string };

/** A client's plan as the plan booking page needs it: its name, when it ends, and credits left for this consultation. */
export type CreditPlanSummary = { subscriptionId: string; name: string; startsAt: string; endsAt: string; left: number };

/**
 * Response of `GET /api/subscriptions/availability?service=<slug>` (signed
 * in): open times for booking with a plan's credit (only while a plan that
 * covers it runs), the consultation's extra form as published now, and the
 * plans that cover it.
 */
export type CreditAvailabilityResponse = {
  ok: true;
  service: string;
  days: AvailabilityDay[];
  form?: ComboFormItem[];
  /** The consultation's built-in form (null for a combo, which uses `form`), so a no-login dialog knows which fields to ask. */
  asks?: BookingAsks | null;
  plans: CreditPlanSummary[];
};

/** Body of `POST /api/subscriptions/book` (signed in): a booking paid with a plan's credit. The email is the account's. */
export type CreditBookingRequest = Omit<CreateOrderRequest, "code" | "expectPaise" | "contact"> & {
  contact: { name: string; phone: string };
};

/** Body of `POST /api/admin/subscriptions` (owners): a plan assigned to a client. */
export type AssignSubscriptionRequest = {
  email: string;
  /** The name to greet them by (else their latest booking's), and their emails' language (else their latest booking's). */
  name?: string;
  locale?: "en" | "hi" | "mr";
  planId: string;
  /** The first day, an Indian date "YYYY-MM-DD" (today or any other). */
  startDate: string;
  /** The last day it can be used ("YYYY-MM-DD"); the plan's validity when left out. */
  lastDate?: string;
  /** Credits per line, for this client only (lines left out keep the plan's). */
  credits?: { lineId: string; credits: number }[];
  /** Paid directly: the amount, and how it came and its reference (for invoices), both optional. */
  payment: ({ kind: "outside"; amountPaise: number } & DirectPaymentInput) | { kind: "free" };
  note?: string;
  /** Email the client their plan. */
  notify: boolean;
};

/** Response of `POST /api/admin/subscriptions`. */
export type AssignSubscriptionResponse = { ok: true; subscriptionId: string };

/**
 * Body of `POST /api/admin/credits`: credits given without a plan (a credit
 * pack). Owners and the team; the team gives complimentary credits only.
 */
export type GiveCreditsRequest = {
  email: string;
  /** The name to greet them by (else their latest booking's or saved record's), and their emails' language. */
  name?: string;
  locale?: "en" | "hi" | "mr";
  /** What the client sees them called; "Session credits" (in their language) when empty. */
  label?: string;
  /** Credits for one consultation, or a pool shared by several, as a plan's lines. */
  lines: { id: string; services: string[]; credits: number }[];
  /** The first and last day they can be used on, Indian dates "YYYY-MM-DD". */
  startDate: string;
  lastDate: string;
  /**
   * Paid directly (owners): the amount, how it came and its reference; or
   * complimentary; or a payment link (owners, online booking only): theirs
   * once they pay `amountPaise` on the link's page, by `payBy` (1 hour to 7
   * days away, and before the last day).
   */
  payment: ({ kind: "outside"; amountPaise: number } & DirectPaymentInput) | { kind: "free" } | { kind: "link"; amountPaise: number; payBy: string };
  note?: string;
  /** Email the client their credits (with a payment link: the link). */
  notify: boolean;
};

/** Response of `POST /api/admin/credits`: the credit pack made, or (a payment link) the link to share. */
export type GiveCreditsResponse = { ok: true; subscriptionId: string | null; link: { id: string; url: string } | null };

/**
 * Response of `GET /api/plans/link/:id`: a payment link for credits, for its
 * public page (`/[lang]/plans/pay/?id=`). `waiting`: can be paid; `failed`:
 * the last attempt failed (they can try again); `paid`: the credits are on
 * the email; `expired`: not paid by `payBy`; `cancelled`: Siddhesh took it back.
 */
export type CreditLinkResponse = {
  ok: true;
  state: "waiting" | "failed" | "paid" | "expired" | "cancelled";
  /** Siddhesh's name for them in the client's language; null for the default "Session credits". */
  label: string | null;
  contactName: string;
  email: string;
  locale: "en" | "hi" | "mr";
  /** Consultations by slug: one, or a pool. */
  lines: { credits: number; services: string[] }[];
  /** Usable from `startsAt` until `endsAt` (exclusive: the last day is the day before). */
  startsAt: string;
  endsAt: string;
  amountPaise: number;
  payBy: string;
};

/** Response of `GET /api/plans/link/:id/checkout`: the payment window for a payment link. */
export type CreditLinkCheckoutResponse = {
  ok: true;
  checkout: CheckoutSession;
  amountPaise: number;
  currency: "INR";
  payBy: string;
  contact: { name: string; email: string; phone: string };
};

/**
 * Body of `POST /api/payments/problem` (anyone; Insights → Payments):
 * the browser saw the payment window close without paying (`dropped`) or fail
 * to open (`not_opened`), for a booking (`bookingId`) or a plan order or
 * payment link for credits (`orderId`). `attempt`: the browser's own id for
 * that try (8–60 letters, digits or dashes).
 */
export type PaymentProblemRequest = {
  bookingId?: string;
  orderId?: string;
  kind: "dropped" | "not_opened";
  attempt: string;
  reason?: string;
};

/** Body of `POST /api/admin/payments/remind` (owners and the team): emails "Having trouble paying?" again, for a booking or a plan order. */
export type PaymentReminderRequest = { bookingId: string; orderId?: never } | { orderId: string; bookingId?: never };

/** Response of `POST /api/admin/payments/remind`: when it was sent. */
export type PaymentReminderResponse = { ok: true; at: string };
