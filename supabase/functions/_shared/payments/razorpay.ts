import { hmacHex, safeEqual } from "../crypto.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import { PaymentError, type Charged, type PaymentAttempt, type PaymentEvent, type PaymentProvider, type ProviderRefund } from "./provider.ts";

const API = "https://api.razorpay.com/v1";

/** Razorpay ids, checked before they go into a URL. */
export const PAYMENT_ID = /^pay_[A-Za-z0-9]{6,40}$/;
export const ORDER_ID = /^order_[A-Za-z0-9]{6,40}$/;
const SIGNATURE = /^[a-f0-9]{64}$/;

/** Checkout's signature: HMAC-SHA256 of "<order id>|<payment id>" with the key secret. */
export const checkoutSignatureOk = async (secret: string, orderId: string, paymentId: string, signature: string) =>
  safeEqual(await hmacHex(secret, `${orderId}|${paymentId}`), signature);

/** A webhook's signature: HMAC-SHA256 of the raw body with the webhook secret. */
export const webhookSignatureOk = async (secret: string, body: string, signature: string) =>
  safeEqual(await hmacHex(secret, body), signature);

type RazorpayPayment = {
  id: string;
  order_id?: string;
  /** In paise: what the client authorized (less than the order's when a bank's instant discount applied). */
  amount?: number;
  status: string;
  method?: string;
  error_description?: string | null;
  /** e.g. BAD_REQUEST_ERROR; `error_reason` is the finer one (incorrect_pin, insufficient_funds…); `error_source`: customer, bank, gateway… */
  error_code?: string | null;
  error_reason?: string | null;
  error_source?: string | null;
  created_at: number;
  /** Only when asked for with `expand[]=offers`. */
  offers?: { items?: { id?: string }[] } | null;
};
type RazorpayRefund = { id: string; payment_id: string; amount: number; status: string };
type RazorpayEvent = {
  event: string;
  payload?: { payment?: { entity?: RazorpayPayment }; refund?: { entity?: RazorpayRefund } };
};

const STATUSES: PaymentAttempt["status"][] = ["created", "authorized", "captured", "failed", "refunded"];

/**
 * The amount and offer a payment carries (webhooks name no offer; fetching
 * the payment with its offers does, by its id only: the id finds it in
 * Razorpay's dashboard, under Offers).
 */
const chargedOf = (payment: RazorpayPayment): Charged => {
  const id = payment.offers?.items?.[0]?.id?.trim().slice(0, 120) || null;
  return {
    amountPaise: typeof payment.amount === "number" ? payment.amount : null,
    offer: id ? { id, code: null, title: null, description: null, type: null, cashbackPaise: null } : null,
  };
};

const toRefund = (refund: RazorpayRefund): ProviderRefund => ({
  id: refund.id,
  paymentId: refund.payment_id,
  amountPaise: refund.amount,
  status: refund.status === "processed" ? "processed" : refund.status === "failed" ? "failed" : "pending",
});

/**
 * Razorpay: orders with manual capture (the client's money is only held
 * until Siddhesh confirms, and Razorpay returns it by itself if he doesn't),
 * capture, refunds at normal speed, Checkout's signed result and the
 * signed webhook. Keys: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
 * `RAZORPAY_WEBHOOK_SECRET`.
 */
export const createRazorpay = (env: BackendEnv, fetcher: Fetch): PaymentProvider => {
  const call = async <T>(path: string, body?: object): Promise<T> => {
    const response = await fetcher(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${btoa(`${env.razorpayKeyId}:${env.razorpayKeySecret}`)}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = (await response.json()) as T & { error?: { code?: string; description?: string } };
    if (!response.ok) {
      throw new PaymentError(response.status, result.error?.code ?? "", result.error?.description ?? `Razorpay ${path} failed`);
    }
    return result;
  };

  const paymentPath = (paymentId: string) => {
    if (!PAYMENT_ID.test(paymentId)) throw new Error("bad payment id");
    return `/payments/${paymentId}`;
  };

  return {
    id: "razorpay",
    configured: Boolean(env.razorpayKeyId && env.razorpayKeySecret),
    live: env.razorpayKeyId.startsWith("rzp_live_"),
    canHold: true,
    pageOnce: false,

    createOrder: async (input) => {
      const order = await call<{ id: string }>("/orders", {
        amount: input.amountPaise,
        currency: "INR",
        receipt: input.receipt,
        notes: input.notes,
        payment: {
          capture: "manual",
          capture_options: { manual_expiry_period: input.holdForMinutes, refund_speed: "normal" },
        },
      });
      return { orderId: order.id };
    },

    capture: async (paymentId, amountPaise) => {
      await call(`${paymentPath(paymentId)}/capture`, { amount: amountPaise, currency: "INR" });
    },

    refund: async ({ paymentId }, amountPaise, notes) =>
      toRefund(await call<RazorpayRefund>(`${paymentPath(paymentId)}/refund`, { amount: amountPaise, speed: "normal", notes })),

    attempts: async (orderId) => {
      if (!ORDER_ID.test(orderId)) throw new Error("bad order id");
      const { items } = await call<{ items: RazorpayPayment[] }>(`/orders/${orderId}/payments`);
      return items.map((item) => ({
        id: item.id,
        status: STATUSES.find((status) => status === item.status) ?? "created",
        method: item.method ?? null,
        failureReason: item.error_description ?? null,
        failureCode: item.error_reason ?? item.error_code ?? null,
        failureSource: item.error_source ?? null,
        createdAt: item.created_at * 1000,
        ...chargedOf(item),
      }));
    },

    checkout: async (orderId) => ({ provider: "razorpay", orderId, publicKey: env.razorpayKeyId }),

    verifyResult: async (result) => {
      const orderId = result.razorpay_order_id ?? "";
      const paymentId = result.razorpay_payment_id ?? "";
      const signature = result.razorpay_signature ?? "";
      if (!ORDER_ID.test(orderId) || !PAYMENT_ID.test(paymentId) || !SIGNATURE.test(signature)) return null;
      if (!(await checkoutSignatureOk(env.razorpayKeySecret, orderId, paymentId, signature))) return null;
      // What was authorized, and any offer that took some off: the charge later must be for exactly that.
      const payment = await call<RazorpayPayment>(`${paymentPath(paymentId)}?expand[]=offers`).catch((error: unknown) => {
        console.error("razorpay payment not readable", error);
        return null;
      });
      return { orderId, paymentId, ...(payment ? { method: payment.method ?? null, ...chargedOf(payment) } : {}) };
    },

    parseWebhook: async (raw, header) => {
      if (!env.razorpayWebhookSecret) return null;
      if (!(await webhookSignatureOk(env.razorpayWebhookSecret, raw, header("X-Razorpay-Signature") ?? ""))) return null;
      const event = JSON.parse(raw) as RazorpayEvent;
      const payment = event.payload?.payment?.entity;
      const refund = event.payload?.refund?.entity;
      const orderId = payment?.order_id ?? "";
      const events: PaymentEvent[] = [];
      switch (event.event) {
        case "payment.authorized":
          if (payment) events.push({ kind: "authorized", orderId, paymentId: payment.id, method: payment.method ?? null, ...chargedOf(payment) });
          break;
        case "payment.captured":
        case "order.paid":
          if (payment) events.push({ kind: "captured", orderId, paymentId: payment.id, method: payment.method ?? null, ...chargedOf(payment) });
          break;
        case "payment.failed":
          if (payment) {
            events.push({
              kind: "failed",
              orderId,
              paymentId: payment.id,
              reason: payment.error_description ?? null,
              code: payment.error_reason ?? payment.error_code ?? null,
              source: payment.error_source ?? null,
              method: payment.method ?? null,
            });
          }
          break;
        case "refund.created":
        case "refund.processed":
        case "refund.failed":
          if (refund) events.push({ kind: "refund", refund: toRefund(refund) });
          break;
        default:
          events.push({ kind: "ignored" });
      }
      return events;
    },

    health: async () => {
      const configured = Boolean(env.razorpayKeyId && env.razorpayKeySecret);
      const live = env.razorpayKeyId.startsWith("rzp_live_");
      if (!configured) return { ok: false, configured: false, live, latencyMs: 0, message: "Keys not set." };
      const started = Date.now();
      try {
        // Listing one payment is a cheap authenticated read: 200 means the keys are accepted.
        await call("/payments?count=1");
        return { ok: true, configured: true, live, latencyMs: Date.now() - started };
      } catch (error) {
        const latencyMs = Date.now() - started;
        if (error instanceof PaymentError) return { ok: false, configured: true, live, latencyMs, message: error.message || "Razorpay refused the keys." };
        return { ok: false, configured: true, live, latencyMs, message: "Could not reach Razorpay." };
      }
    },
  };
};
