import { hmacBase64, safeEqual, sha256Hex } from "../crypto.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import { PaymentError, type Charged, type PaymentAttempt, type PaymentEvent, type PaymentProvider, type ProviderRefund } from "./provider.ts";

/** The API version every call asks for (and the one to choose for webhooks in Cashfree's dashboard). */
export const CASHFREE_VERSION = "2025-01-01";
const API = { sandbox: "https://sandbox.cashfree.com/pg", production: "https://api.cashfree.com/pg" } as const;

/** Our order ids at Cashfree (letters, digits, _ and -; 3 to 45), checked before they go into a URL. */
export const ORDER_ID = /^[A-Za-z0-9_-]{3,45}$/;
/** Cashfree may refuse an order that closes sooner; a payment after the booking's own deadline still reaches Siddhesh as a request. */
const MIN_ORDER_MINUTES = 16;
/** Cashfree's tag limits: at most 10, each value up to 255 characters. */
const MAX_TAGS = 10;

/** Rupees with two decimals, from paise: Cashfree's amounts are in rupees. */
export const rupees = (paise: number) => Math.round(paise) / 100;
const toPaise = (rupeeAmount: unknown) => Math.round(Number(rupeeAmount) * 100);

/**
 * The phone Cashfree wants: an Indian mobile as its 10 digits, another
 * country's with its + code. Without one the booking can't give (a payment
 * link's client may have none), a stand-in, which Cashfree allows.
 */
export const cashfreePhone = (phone: string): string => {
  const typed = phone.replace(/[\s().-]/g, "");
  const indian = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(typed);
  if (indian?.[1]) return indian[1];
  if (/^\+[1-9]\d{7,14}$/.test(typed)) return typed;
  return "9999999999";
};

/** The webhook's signature: HMAC-SHA256 of the timestamp header followed by the raw body, with the client secret, base64. */
export const webhookSignature = (secret: string, timestamp: string, body: string) => hmacBase64(secret, `${timestamp}${body}`);

type CashfreeOrder = { order_id: string; payment_session_id: string; order_status: string };
/** An offer Cashfree applied to a payment (set up in its dashboard: Offers). */
type CashfreeOffer = {
  offer_id?: string | null;
  /** DISCOUNT, CASHBACK, DISCOUNT_AND_CASHBACK or NO_COST_EMI. */
  offer_type?: string | null;
  offer_meta?: { offer_title?: string | null; offer_description?: string | null; offer_code?: string | null } | null;
  /** In rupees. */
  offer_redemption?: { redemption_status?: string | null; discount_amount?: number | string | null; cashback_amount?: number | string | null } | null;
};
type CashfreePayment = {
  cf_payment_id: string | number;
  payment_status: string;
  /** In rupees: what the client paid (less than the order's when a Cashfree offer applied). */
  payment_amount?: number | string | null;
  payment_offers?: CashfreeOffer[] | null;
  payment_group?: string | null;
  payment_message?: string | null;
  payment_time?: string | null;
  payment_completion_time?: string | null;
  error_details?: CashfreeError | null;
};
/** Why a payment failed: `error_reason` is the finer code (e.g. insufficient_funds), `error_source` whom it blames (customer, bank…). */
type CashfreeError = { error_code?: string | null; error_description?: string | null; error_reason?: string | null; error_source?: string | null };
type CashfreeRefund = { cf_refund_id: string | number; cf_payment_id?: string | number | null; refund_amount: number | string; refund_status: string };
type CashfreeEvent = {
  type?: string;
  data?: {
    order?: { order_id?: string };
    payment?: CashfreePayment;
    error_details?: CashfreeError | null;
    payment_offers?: CashfreeOffer[] | null;
    refund?: CashfreeRefund;
    auto_refund?: CashfreeRefund;
  };
};

/** Cashfree's payment states in ours: it charges at once, so a success is a capture. */
const ATTEMPT: Record<string, PaymentAttempt["status"]> = {
  SUCCESS: "captured",
  FAILED: "failed",
  USER_DROPPED: "failed",
  CANCELLED: "failed",
  VOID: "failed",
  PENDING: "created",
  NOT_ATTEMPTED: "created",
};

/** Its payment groups in the words Razorpay used ("upi", "card", "netbanking", "wallet"), so the dashboard reads the same. */
const methodOf = (group: string | null | undefined): string | null => {
  if (!group) return null;
  if (group.includes("upi")) return "upi";
  if (group.endsWith("_card") && !group.includes("emi")) return "card";
  if (group === "net_banking") return "netbanking";
  return group;
};

/** Why a payment failed, in Cashfree's words (a webhook sends the error beside the payment). */
const reasonOf = (payment: CashfreePayment, errors?: CashfreePayment["error_details"]) =>
  (errors ?? payment.error_details)?.error_description?.trim() || payment.payment_message?.trim() || null;

/** The failure's code and whom it blames, when Cashfree says (a dropped or cancelled payment has its status as the code). */
const failureOf = (payment: CashfreePayment, errors?: CashfreePayment["error_details"]) => {
  const details = errors ?? payment.error_details;
  const status = payment.payment_status === "USER_DROPPED" || payment.payment_status === "CANCELLED" ? payment.payment_status : null;
  return { code: details?.error_reason?.trim() || details?.error_code?.trim() || status, source: details?.error_source?.trim() || null };
};

/** Rupees as Cashfree sends them (a number or a string), in paise; null when it sent none. */
const paiseOf = (amount: number | string | null | undefined) =>
  amount === undefined || amount === null || amount === "" || !Number.isFinite(Number(amount)) ? null : toPaise(amount);

/** A field Cashfree may leave empty, trimmed and kept short. */
const textOf = (value: string | null | undefined, max = 120) => value?.trim().slice(0, max) || null;

/** What the client paid and the offer that took some off or gives cashback (a webhook sends its offers beside the payment). */
const chargedOf = (payment: CashfreePayment, offers?: CashfreeOffer[] | null): Charged => {
  const offer = (offers ?? payment.payment_offers ?? []).find((item) => (item.offer_redemption?.redemption_status ?? "SUCCESS") === "SUCCESS");
  return {
    amountPaise: paiseOf(payment.payment_amount),
    offer: offer
      ? {
          id: textOf(offer.offer_id),
          code: textOf(offer.offer_meta?.offer_code, 60),
          title: textOf(offer.offer_meta?.offer_title),
          description: textOf(offer.offer_meta?.offer_description, 300),
          type: textOf(offer.offer_type, 40),
          cashbackPaise: paiseOf(offer.offer_redemption?.cashback_amount),
        }
      : null,
  };
};

const toAttempt = (payment: CashfreePayment): PaymentAttempt => {
  const status = ATTEMPT[payment.payment_status] ?? "created";
  return {
    id: String(payment.cf_payment_id),
    status,
    method: methodOf(payment.payment_group),
    failureReason: status === "failed" ? reasonOf(payment) : null,
    ...(status === "failed" ? (({ code, source }) => ({ failureCode: code, failureSource: source }))(failureOf(payment)) : {}),
    createdAt: Date.parse(payment.payment_completion_time ?? payment.payment_time ?? "") || 0,
    ...chargedOf(payment),
  };
};

const toRefund = (refund: CashfreeRefund, paymentId?: string): ProviderRefund => ({
  id: String(refund.cf_refund_id),
  paymentId: refund.cf_payment_id !== undefined && refund.cf_payment_id !== null ? String(refund.cf_payment_id) : (paymentId ?? ""),
  amountPaise: toPaise(refund.refund_amount),
  status: refund.refund_status === "SUCCESS" ? "processed" : ["CANCELLED", "REJECTED", "FAILED"].includes(refund.refund_status) ? "failed" : "pending",
});

/** A short random part for ids (letters and digits). */
const randomPart = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => (byte % 36).toString(36)).join("");

/**
 * Cashfree Payments: orders the client pays in Cashfree's window (UPI,
 * cards, net banking, wallets), refunds at standard speed, and its signed
 * webhook. Its window can't hold money (Cashfree's holds need its separate
 * server-to-server flow), so payments are charged when made, and a request
 * Siddhesh doesn't take is refunded in full (`canHold: false`). The window
 * hands back no signature, so its result is checked by asking Cashfree.
 * Keys: `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET` (also checks the
 * webhooks), `CASHFREE_ENV` (`sandbox` or `production`).
 */
export const createCashfree = (env: BackendEnv, fetcher: Fetch, now: () => number = Date.now): PaymentProvider => {
  const base = API[env.cashfreeEnv];
  /** Each order's payment session, kept from making it so its window opens without asking again. */
  const sessions = new Map<string, string>();

  const call = async <T>(path: string, init: { body?: object; idempotencyKey?: string } = {}): Promise<T> => {
    const response = await fetcher(`${base}${path}`, {
      method: init.body ? "POST" : "GET",
      headers: {
        "x-client-id": env.cashfreeClientId,
        "x-client-secret": env.cashfreeClientSecret,
        "x-api-version": CASHFREE_VERSION,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.idempotencyKey ? { "x-idempotency-key": init.idempotencyKey } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await response.text();
    let result: unknown = null;
    try {
      result = text ? JSON.parse(text) : null;
    } catch {
      result = null;
    }
    if (!response.ok) {
      const error = (result ?? {}) as { code?: string; message?: string };
      throw new PaymentError(response.status, error.code ?? "", error.message ?? `Cashfree ${path} failed (${response.status})`);
    }
    return result as T;
  };

  const orderPath = (orderId: string) => {
    if (!ORDER_ID.test(orderId)) throw new Error("bad order id");
    return `/orders/${orderId}`;
  };

  const attempts = async (orderId: string) => (await call<CashfreePayment[]>(`${orderPath(orderId)}/payments`)).map(toAttempt);

  return {
    id: "cashfree",
    configured: Boolean(env.cashfreeClientId && env.cashfreeClientSecret),
    live: env.cashfreeEnv === "production",
    canHold: false,
    pageOnce: false,

    createOrder: async (input) => {
      const orderId = `${input.receipt.replace(/[^A-Za-z0-9_-]/g, "")}-${randomPart(8)}`.slice(-45);
      const name = input.customer.name.trim();
      const email = input.customer.email.trim();
      const order = await call<CashfreeOrder>("/orders", {
        idempotencyKey: crypto.randomUUID(),
        body: {
          order_id: orderId,
          order_amount: rupees(input.amountPaise),
          order_currency: "INR",
          customer_details: {
            // The same client keeps one id (their email, hashed: it says nothing about them).
            customer_id: `c${(await sha256Hex(email.toLowerCase())).slice(0, 40)}`,
            customer_phone: cashfreePhone(input.customer.phone),
            ...(name.length >= 3 ? { customer_name: name.slice(0, 100) } : {}),
            ...(email.length >= 3 && email.length <= 100 ? { customer_email: email } : {}),
          },
          order_meta: {
            return_url: input.returnUrl.slice(0, 250),
            notify_url: `${env.supabaseUrl}/functions/v1/api/webhooks/cashfree`,
          },
          order_expiry_time: new Date(Math.max(Date.parse(input.payBy) || 0, now() + MIN_ORDER_MINUTES * 60_000)).toISOString(),
          order_note: `Vidhilikhit ${input.receipt}`.slice(0, 200),
          order_tags: Object.fromEntries(
            Object.entries(input.notes)
              .filter(([, value]) => value !== "")
              .slice(0, MAX_TAGS)
              .map(([key, value]) => [key, value.slice(0, 255)]),
          ),
        },
      });
      sessions.set(order.order_id, order.payment_session_id);
      return { orderId: order.order_id };
    },

    capture: async () => {
      throw new PaymentError(400, "cannot_hold", "Cashfree charges payments when they're made; there is nothing to charge later.");
    },

    refund: async ({ orderId, paymentId }, amountPaise, notes) => {
      const refundId = `rf-${randomPart(16)}`;
      const note = `Refund${notes.reason ? `: ${notes.reason}` : ""}`.slice(0, 100);
      const refund = await call<CashfreeRefund>(`${orderPath(orderId)}/refunds`, {
        idempotencyKey: refundId,
        body: { refund_amount: rupees(amountPaise), refund_id: refundId, refund_note: note, refund_speed: "STANDARD" },
      });
      return toRefund(refund, paymentId);
    },

    attempts,

    checkout: async (orderId) => {
      let sessionId = sessions.get(orderId);
      if (!sessionId) {
        sessionId = (await call<CashfreeOrder>(orderPath(orderId))).payment_session_id;
        sessions.set(orderId, sessionId);
      }
      return { provider: "cashfree", orderId, sessionId, mode: env.cashfreeEnv };
    },

    verifyResult: async (result) => {
      const orderId = result.order_id ?? "";
      if (!ORDER_ID.test(orderId)) return null;
      const paid = (await attempts(orderId)).find((attempt) => attempt.status === "captured");
      return paid ? { orderId, paymentId: paid.id, method: paid.method, captured: true, amountPaise: paid.amountPaise, offer: paid.offer } : null;
    },

    parseWebhook: async (raw, header) => {
      if (!env.cashfreeClientSecret) return null;
      const timestamp = header("x-webhook-timestamp") ?? "";
      const signature = header("x-webhook-signature") ?? "";
      if (!timestamp || !signature) return null;
      if (!safeEqual(await webhookSignature(env.cashfreeClientSecret, timestamp, raw), signature)) return null;
      let event: CashfreeEvent;
      try {
        event = JSON.parse(raw) as CashfreeEvent;
      } catch {
        return [{ kind: "ignored" }];
      }
      const orderId = event.data?.order?.order_id ?? "";
      const payment = event.data?.payment;
      const refund = event.data?.refund ?? event.data?.auto_refund;
      const events: PaymentEvent[] = [];
      switch (event.type) {
        case "PAYMENT_SUCCESS_WEBHOOK":
          if (payment && orderId) {
            events.push({ kind: "captured", orderId, paymentId: String(payment.cf_payment_id), method: methodOf(payment.payment_group), ...chargedOf(payment, event.data?.payment_offers) });
          }
          break;
        case "PAYMENT_FAILED_WEBHOOK":
        case "PAYMENT_USER_DROPPED_WEBHOOK":
          if (payment && orderId) {
            const failure = failureOf(payment, event.data?.error_details);
            events.push({
              kind: "failed",
              orderId,
              paymentId: String(payment.cf_payment_id),
              reason: reasonOf(payment, event.data?.error_details),
              code: failure.code ?? (event.type === "PAYMENT_USER_DROPPED_WEBHOOK" ? "USER_DROPPED" : null),
              source: failure.source,
              method: methodOf(payment.payment_group),
            });
          }
          break;
        case "REFUND_STATUS_WEBHOOK":
        case "AUTO_REFUND_STATUS_WEBHOOK":
          if (refund) events.push({ kind: "refund", refund: toRefund(refund) });
          break;
        default:
          events.push({ kind: "ignored" });
      }
      return events.length > 0 ? events : [{ kind: "ignored" }];
    },

    health: async () => {
      const configured = Boolean(env.cashfreeClientId && env.cashfreeClientSecret);
      const live = env.cashfreeEnv === "production";
      if (!configured) return { ok: false, configured: false, live, latencyMs: 0, message: "Keys not set." };
      const started = now();
      try {
        // A GET on an order that can't exist: Cashfree answers "order not found" only once the keys are accepted.
        await call(`/orders/healthcheck_${randomPart(12)}`);
        return { ok: true, configured: true, live, latencyMs: now() - started };
      } catch (error) {
        const latencyMs = now() - started;
        if (error instanceof PaymentError) {
          // 404 = authenticated and reachable; the probe order simply doesn't exist → healthy.
          if (error.status === 404) return { ok: true, configured: true, live, latencyMs };
          return { ok: false, configured: true, live, latencyMs, message: error.message || "Cashfree refused the keys." };
        }
        return { ok: false, configured: true, live, latencyMs, message: "Could not reach Cashfree." };
      }
    },
  };
};
