import { safeEqual, sha256Hex } from "../crypto.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import { PaymentError, type PaymentAttempt, type PaymentEvent, type PaymentProvider, type ProviderRefund } from "./provider.ts";

/**
 * PhonePe Payment Gateway, Standard Checkout (v2, OAuth):
 * https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-integration-website
 * Sandbox and production differ only in their hosts (and the keys).
 */
export const PHONEPE_HOSTS = {
  sandbox: { auth: "https://api-preprod.phonepe.com/apis/pg-sandbox", pg: "https://api-preprod.phonepe.com/apis/pg-sandbox" },
  production: { auth: "https://api.phonepe.com/apis/identity-manager", pg: "https://api.phonepe.com/apis/pg" },
} as const;

/** Our order ids at PhonePe (its `merchantOrderId`: letters, digits, _ and -; at most 63), checked before they go into a URL. */
export const ORDER_ID = /^[A-Za-z0-9_-]{3,63}$/;
/** An order takes payments for 5 minutes to an hour (`expireAfter`, seconds). */
const MIN_EXPIRE_SECONDS = 300;
const MAX_EXPIRE_SECONDS = 3600;
/** At least this long, so a payment just after the booking's own 10 minutes still reaches Siddhesh as a request (as with Cashfree). */
const MIN_ORDER_MINUTES = 16;
/** A token is fetched again this long before it runs out. */
const TOKEN_MARGIN_MS = 5 * 60_000;

/** PhonePe's payment modes in the words Razorpay used ("upi", "card", "netbanking", "wallet"), so the dashboard reads the same. */
export const phonepeMethod = (mode: string | null | undefined): string | null => {
  if (!mode) return null;
  const upper = mode.toUpperCase();
  if (upper.startsWith("UPI")) return "upi";
  if (upper.includes("CARD")) return "card";
  if (upper.includes("NET_BANKING")) return "netbanking";
  if (upper.includes("WALLET")) return "wallet";
  return mode.toLowerCase().slice(0, 40);
};

/** PhonePe's error codes (e.g. `PAYMENT_DECLINED`) as words: "Payment declined". */
const words = (code: string | null | undefined): string | null => {
  const text = code?.trim().replace(/_/g, " ").toLowerCase();
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : null;
};

/** PhonePe's epoch times may come in seconds or milliseconds: always milliseconds. */
const millis = (time: number | string | null | undefined): number => {
  const value = Number(time);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value < 1e12 ? value * 1000 : value;
};

/** A webhook's Authorization header: SHA-256 (hex) of "username:password", as set for the webhook in PhonePe's dashboard. */
export const phonepeWebhookAuth = (username: string, password: string) => sha256Hex(`${username}:${password}`);

type Token = { token: string; expiresAt: number };
type TokenResponse = { access_token?: string; token_type?: string; expires_at?: number | string };
type PhonePePaymentDetail = {
  transactionId?: string | null;
  paymentMode?: string | null;
  timestamp?: number | string | null;
  amount?: number | string | null;
  state?: string | null;
  errorCode?: string | null;
  detailedErrorCode?: string | null;
};
type PhonePeOrderStatus = {
  orderId?: string;
  state?: string;
  amount?: number | string;
  errorCode?: string | null;
  detailedErrorCode?: string | null;
  errorContext?: { errorCode?: string | null; detailedErrorCode?: string | null; description?: string | null } | null;
  paymentDetails?: PhonePePaymentDetail[] | null;
};
type PhonePeCreated = { orderId?: string; state?: string; expireAt?: number | string; redirectUrl?: string };
type PhonePeRefund = {
  merchantRefundId?: string | null;
  refundId?: string | null;
  originalMerchantOrderId?: string | null;
  amount?: number | string | null;
  state?: string | null;
  paymentDetails?: PhonePePaymentDetail[] | null;
};
type PhonePeEvent = { event?: string; payload?: PhonePeOrderStatus & PhonePeRefund & { merchantOrderId?: string } };

/** Its payment states in ours: it charges at once, so a completed payment is a capture. */
const ATTEMPT: Record<string, PaymentAttempt["status"]> = { COMPLETED: "captured", FAILED: "failed", PENDING: "created" };

const toAttempt = (detail: PhonePePaymentDetail, index: number, reason: string | null): PaymentAttempt => {
  const status = ATTEMPT[(detail.state ?? "").toUpperCase()] ?? "created";
  const amount = Number(detail.amount);
  return {
    id: detail.transactionId?.trim() || `attempt-${index + 1}`,
    status,
    method: phonepeMethod(detail.paymentMode),
    failureReason: status === "failed" ? (reason ?? words(detail.detailedErrorCode) ?? words(detail.errorCode)) : null,
    failureCode: status === "failed" ? detail.detailedErrorCode?.trim() || detail.errorCode?.trim() || null : null,
    createdAt: millis(detail.timestamp),
    amountPaise: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : null,
    offer: null,
  };
};

/** Every attempt in an order's status, the order's own explanation going to the latest failure. */
const attemptsOf = (status: PhonePeOrderStatus): PaymentAttempt[] => {
  const details = status.paymentDetails ?? [];
  const reason = status.errorContext?.description?.trim() || null;
  const latestFailed = details.reduce((latest, detail, index) => ((detail.state ?? "").toUpperCase() === "FAILED" ? index : latest), -1);
  return details.map((detail, index) => toAttempt(detail, index, index === latestFailed ? reason : null));
};

const refundState = (state: string | null | undefined): ProviderRefund["status"] => {
  const upper = (state ?? "").toUpperCase();
  if (upper === "COMPLETED") return "processed";
  if (upper === "FAILED") return "failed";
  return "pending";
};

/** A short random part for ids (letters and digits). */
const randomPart = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => (byte % 36).toString(36)).join("");

/** Tokens by environment and client, kept between requests while the function stays warm (a token lasts days). */
const tokens = new Map<string, Token>();

/** Forgets the tokens kept (tests). */
export const forgetPhonePeTokens = () => tokens.clear();

/**
 * PhonePe Payment Gateway: orders the client pays on PhonePe's page in its
 * iframe over the booking page (UPI, cards, net banking), refunds, and its
 * webhook (checked with the user name and password set for it). It charges
 * at once (Standard Checkout has no holding), so a request Siddhesh doesn't
 * take is refunded in full (`canHold: false`). The window hands back no
 * signature, so its result is checked by asking PhonePe. An order takes
 * payments for an hour at most, and PhonePe gives its page only when the
 * order is made (`pageOnce`): the backend keeps the page with the payment,
 * and makes a new order when a payment link is opened after it ran out.
 */
export const createPhonePe = (env: BackendEnv, fetcher: Fetch, now: () => number = Date.now): PaymentProvider => {
  const hosts = PHONEPE_HOSTS[env.phonepeEnv];
  const configured = Boolean(env.phonepeClientId && env.phonepeClientSecret);
  const live = env.phonepeEnv === "production";
  const tokenKey = `${env.phonepeEnv}:${env.phonepeClientId}`;
  /** Each order's page, kept from making it so the window opens in the same request. */
  const pages = new Map<string, string>();

  const parse = async (response: Response): Promise<unknown> => {
    const text = await response.text();
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  };

  const token = async (fresh = false): Promise<string> => {
    const kept = tokens.get(tokenKey);
    if (!fresh && kept && kept.expiresAt - TOKEN_MARGIN_MS > now()) return kept.token;
    const response = await fetcher(`${hosts.auth}/v1/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        client_id: env.phonepeClientId,
        client_version: env.phonepeClientVersion,
        client_secret: env.phonepeClientSecret,
        grant_type: "client_credentials",
      }).toString(),
    });
    const result = ((await parse(response)) ?? {}) as TokenResponse & { code?: string; message?: string };
    if (!response.ok || !result.access_token) {
      tokens.delete(tokenKey);
      throw new PaymentError(response.status || 401, result.code ?? "auth_failed", result.message ?? "PhonePe refused the keys.");
    }
    // No expiry given: keep it an hour (it's fetched again sooner than it needs to be, never later).
    const expiresAt = millis(result.expires_at) || now() + 60 * 60_000;
    tokens.set(tokenKey, { token: result.access_token, expiresAt });
    return result.access_token;
  };

  const call = async <T>(path: string, body?: object, retried = false): Promise<T> => {
    const response = await fetcher(`${hosts.pg}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `O-Bearer ${await token(retried)}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    // A token PhonePe no longer takes (revoked, or the clock was off): one more try with a new one.
    if (response.status === 401 && !retried) {
      await response.body?.cancel();
      return call<T>(path, body, true);
    }
    const result = await parse(response);
    if (!response.ok) {
      const error = (result ?? {}) as { code?: string; message?: string };
      throw new PaymentError(response.status, error.code ?? "", error.message ?? `PhonePe ${path} failed (${response.status})`);
    }
    return result as T;
  };

  const statusPath = (orderId: string) => {
    if (!ORDER_ID.test(orderId)) throw new Error("bad order id");
    return `/checkout/v2/order/${orderId}/status?details=true&errorContext=true`;
  };

  const orderStatus: NonNullable<PaymentProvider["orderStatus"]> = async (orderId) => {
    const status = await call<PhonePeOrderStatus>(statusPath(orderId));
    const state = (status.state ?? "").toUpperCase();
    return { state: state === "COMPLETED" ? "paid" : state === "FAILED" ? "failed" : "open", attempts: attemptsOf(status) };
  };
  const attempts = async (orderId: string) => (await orderStatus(orderId)).attempts;

  const toRefund = (refund: PhonePeRefund, paymentId?: string): ProviderRefund => ({
    // Ours (`merchantRefundId`) when PhonePe sends it back: both the refund's answer and its webhook carry it.
    id: refund.merchantRefundId?.trim() || refund.refundId?.trim() || "",
    paymentId: refund.paymentDetails?.find((detail) => detail.transactionId)?.transactionId ?? paymentId ?? "",
    amountPaise: Math.round(Number(refund.amount) || 0),
    status: refundState(refund.state),
  });

  return {
    id: "phonepe",
    configured,
    live,
    canHold: false,
    pageOnce: true,

    createOrder: async (input) => {
      const orderId = `${input.receipt.replace(/[^A-Za-z0-9_-]/g, "")}-${randomPart(8)}`.slice(-63);
      const until = Math.max(Date.parse(input.payBy) || 0, now() + MIN_ORDER_MINUTES * 60_000);
      const expireAfter = Math.min(MAX_EXPIRE_SECONDS, Math.max(MIN_EXPIRE_SECONDS, Math.round((until - now()) / 1000)));
      const created = await call<PhonePeCreated>("/checkout/v2/pay", {
        merchantOrderId: orderId,
        amount: Math.round(input.amountPaise),
        expireAfter,
        // udf1–udf10: up to 256 characters each, no format required.
        metaInfo: Object.fromEntries(
          Object.entries(input.notes)
            .filter(([, value]) => value !== "")
            .slice(0, 10)
            .map(([key, value], index) => [`udf${index + 1}`, `${key}:${value}`.slice(0, 256)]),
        ),
        paymentFlow: {
          type: "PG_CHECKOUT",
          message: `Vidhilikhit ${input.receipt}`.slice(0, 100),
          merchantUrls: { redirectUrl: input.returnUrl },
        },
      });
      if (!created.redirectUrl?.startsWith("https://")) throw new PaymentError(502, "no_page", "PhonePe didn't give a payment page for the order.");
      pages.set(orderId, created.redirectUrl);
      const expiresAt = millis(created.expireAt) || now() + expireAfter * 1000;
      return { orderId, page: { url: created.redirectUrl, expiresAt: new Date(expiresAt).toISOString() } };
    },

    capture: async () => {
      throw new PaymentError(400, "cannot_hold", "PhonePe charges payments when they're made; there is nothing to charge later.");
    },

    refund: async ({ orderId, paymentId }, amountPaise) => {
      if (!ORDER_ID.test(orderId)) throw new Error("bad order id");
      const merchantRefundId = `rf-${randomPart(16)}`;
      const refund = await call<PhonePeRefund>("/payments/v2/refund", { merchantRefundId, originalMerchantOrderId: orderId, amount: Math.round(amountPaise) });
      return toRefund({ ...refund, merchantRefundId, amount: refund.amount ?? amountPaise }, paymentId);
    },

    attempts,
    orderStatus,

    checkout: async (orderId, page) => {
      const tokenUrl = page?.url ?? pages.get(orderId);
      if (!tokenUrl) throw new PaymentError(409, "no_page", "PhonePe's payment page for this order isn't known; a new order is needed.");
      return { provider: "phonepe", orderId, tokenUrl };
    },

    verifyResult: async (result) => {
      const orderId = result.order_id ?? "";
      if (!ORDER_ID.test(orderId)) return null;
      const paid = (await attempts(orderId)).find((attempt) => attempt.status === "captured");
      return paid ? { orderId, paymentId: paid.id, method: paid.method, captured: true, amountPaise: paid.amountPaise, offer: null } : null;
    },

    parseWebhook: async (raw, header) => {
      if (!env.phonepeWebhookUsername || !env.phonepeWebhookPassword) return null;
      // Hex, maybe with a "SHA256 " in front; compared without regard to case.
      const sent = (header("authorization") ?? "")
        .trim()
        .replace(/^sha256\s+/i, "")
        .toLowerCase();
      if (!sent || !safeEqual(await phonepeWebhookAuth(env.phonepeWebhookUsername, env.phonepeWebhookPassword), sent)) return null;
      let event: PhonePeEvent;
      try {
        event = JSON.parse(raw) as PhonePeEvent;
      } catch {
        return [{ kind: "ignored" }];
      }
      const payload = event.payload ?? {};
      const name = (event.event ?? "").toLowerCase();
      // PhonePe's advice: go by the payload's state, not the event's name.
      const state = (payload.state ?? "").toUpperCase();
      // Orders: the dashboard names them `pg.order.*`, the docs `checkout.order.*`; refunds `pg.refund.*`.
      if (name.startsWith("checkout.order.") || name.startsWith("pg.order.")) {
        const orderId = payload.merchantOrderId ?? "";
        if (!ORDER_ID.test(orderId)) return [{ kind: "ignored" }];
        const tried = attemptsOf(payload);
        if (state === "COMPLETED") {
          const paid = tried.find((attempt) => attempt.status === "captured") ?? tried.at(-1);
          if (!paid) return [{ kind: "ignored" }];
          return [{ kind: "captured", orderId, paymentId: paid.id, method: paid.method, amountPaise: paid.amountPaise, offer: null }];
        }
        if (state === "FAILED") {
          const failed = [...tried].reverse().find((attempt) => attempt.status === "failed");
          const reason = payload.errorContext?.description?.trim() || failed?.failureReason || words(payload.detailedErrorCode) || words(payload.errorCode);
          const code = payload.detailedErrorCode?.trim() || payload.errorCode?.trim() || failed?.failureCode || null;
          return [{ kind: "failed", orderId, paymentId: failed?.id ?? `${orderId}-failed`, reason, code, method: failed?.method ?? null }];
        }
        return [{ kind: "ignored" }];
      }
      if (name.startsWith("pg.refund.")) {
        const refund = toRefund(payload);
        return refund.id ? [{ kind: "refund", refund }] : [{ kind: "ignored" }];
      }
      return [{ kind: "ignored" } satisfies PaymentEvent];
    },

    health: async () => {
      if (!configured) return { ok: false, configured: false, live, latencyMs: 0, message: "Keys not set." };
      const started = now();
      // A fresh token proves the keys.
      try {
        await token(true);
      } catch (error) {
        const latencyMs = now() - started;
        if (error instanceof PaymentError) return { ok: false, configured: true, live, latencyMs, message: error.message || "PhonePe refused the keys." };
        return { ok: false, configured: true, live, latencyMs, message: "Could not reach PhonePe." };
      }
      // Then the status of an order that can't exist: PhonePe answers "no such order" only once it accepts the token.
      try {
        await call(statusPath(`healthcheck_${randomPart(12)}`));
        return { ok: true, configured: true, live, latencyMs: now() - started };
      } catch (error) {
        const latencyMs = now() - started;
        if (error instanceof PaymentError) {
          if (error.status === 400 || error.status === 404) return { ok: true, configured: true, live, latencyMs };
          return { ok: false, configured: true, live, latencyMs, message: error.message || "PhonePe refused the request." };
        }
        return { ok: false, configured: true, live, latencyMs, message: "Could not reach PhonePe." };
      }
    },
  };
};
