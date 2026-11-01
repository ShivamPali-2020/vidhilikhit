import { hmacHex, safeEqual } from "./crypto.ts";
import type { BackendEnv } from "./env.ts";
import type { Fetch } from "./http.ts";

const API = "https://api.razorpay.com/v1";

/** Razorpay ids, checked before they go into a URL. */
export const PAYMENT_ID = /^pay_[A-Za-z0-9]{6,40}$/;
export const ORDER_ID = /^order_[A-Za-z0-9]{6,40}$/;

/** A refused Razorpay request. */
export class RazorpayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RazorpayError";
  }
}

/** Checkout's signature: HMAC-SHA256 of "<order id>|<payment id>" with the key secret. */
export const checkoutSignatureOk = async (secret: string, orderId: string, paymentId: string, signature: string) =>
  safeEqual(await hmacHex(secret, `${orderId}|${paymentId}`), signature);

/** A webhook's signature: HMAC-SHA256 of the raw body with the webhook secret. */
export const webhookSignatureOk = async (secret: string, body: string, signature: string) =>
  safeEqual(await hmacHex(secret, body), signature);

type Order = { id: string; amount: number; currency: string; status: string };
type Payment = { id: string; status: string; amount: number };
/** A payment made against an order: `created` (in progress), `authorized`, `captured`, `refunded` or `failed`. */
export type OrderPayment = { id: string; status: string; method?: string; error_description?: string | null; created_at: number };
type Refund = { id: string; status: string; amount: number };

/**
 * Razorpay's REST API (orders and their payments, capture, refunds) with the key pair. Orders
 * use manual capture: the client's money is only held until Siddhesh
 * confirms, and Razorpay returns it by itself if he doesn't.
 */
export const createRazorpay = (env: BackendEnv, fetcher: Fetch) => {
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
      throw new RazorpayError(response.status, result.error?.code ?? "", result.error?.description ?? `Razorpay ${path} failed`);
    }
    return result;
  };

  return {
    /** An order for the booking; payments made against it stay authorised for `holdForMinutes`, then go back. */
    createOrder: (input: { amountPaise: number; receipt: string; notes: Record<string, string>; holdForMinutes: number }) =>
      call<Order>("/orders", {
        amount: input.amountPaise,
        currency: "INR",
        receipt: input.receipt,
        notes: input.notes,
        payment: {
          capture: "manual",
          capture_options: { manual_expiry_period: input.holdForMinutes, refund_speed: "normal" },
        },
      }),
    /** Charges a held payment (when Siddhesh confirms). */
    capture: (paymentId: string, amountPaise: number) => {
      if (!PAYMENT_ID.test(paymentId)) throw new Error("bad payment id");
      return call<Payment>(`/payments/${paymentId}/capture`, { amount: amountPaise, currency: "INR" });
    },
    /** Every payment attempted against an order (Razorpay's own word, for when its webhook is late or missing). */
    orderPayments: async (orderId: string) => {
      if (!ORDER_ID.test(orderId)) throw new Error("bad order id");
      return (await call<{ items: OrderPayment[] }>(`/orders/${orderId}/payments`)).items;
    },
    /** Refunds part or all of a charged payment (normal speed, so it costs nothing extra). */
    refund: (paymentId: string, amountPaise: number, notes: Record<string, string>) => {
      if (!PAYMENT_ID.test(paymentId)) throw new Error("bad payment id");
      return call<Refund>(`/payments/${paymentId}/refund`, { amount: amountPaise, speed: "normal", notes });
    },
  };
};

export type Razorpay = ReturnType<typeof createRazorpay>;
