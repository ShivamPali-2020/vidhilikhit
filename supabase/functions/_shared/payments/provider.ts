import type { CheckoutSession, PaymentProviderId } from "../../../../src/types/api.ts";

/**
 * The contract every payment gateway meets, so the booking code never talks
 * to one directly (`docs/booking-payments/SKILL.md` → Payment providers).
 * Razorpay (`razorpay.ts`) and Cashfree (`cashfree.ts`); another gateway is
 * one more file like them, listed in `index.ts` and picked with the
 * `PAYMENT_PROVIDER` secret.
 * The website's side is `src/lib/payments/`.
 */

/** One payment attempted against an order, in the gateway's words turned into ours. */
export type PaymentAttempt = {
  id: string;
  /** `created` = still in progress (e.g. a UPI request not answered yet). */
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  method: string | null;
  failureReason: string | null;
  /** When it was attempted (ms since 1970), to find the latest failure. */
  createdAt: number;
};

/** A refund as the gateway reports it (when starting one, or in a webhook). */
export type ProviderRefund = { id: string; paymentId: string; amountPaise: number; status: "pending" | "processed" | "failed" };

/** What a webhook call means for us; a gateway's other events are `ignored`. */
export type PaymentEvent =
  | { kind: "authorized"; orderId: string; paymentId: string; method: string | null }
  | { kind: "captured"; orderId: string; paymentId: string; method: string | null }
  | { kind: "failed"; orderId: string; paymentId: string; reason: string | null }
  | { kind: "refund"; refund: ProviderRefund }
  | { kind: "ignored" };

/** A refused gateway request; `message` is the gateway's own words, shown to the owner. */
export class PaymentError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

export type PaymentProvider = {
  id: PaymentProviderId;
  /** Its keys are set. Without them, booking routes answer "not set up yet". */
  configured: boolean;
  /** Its keys take real money (not test keys). */
  live: boolean;
  /**
   * Payments can be held and charged later (manual capture). Without it,
   * orders are charged when paid, and a request that isn't confirmed is
   * refunded in full instead of released.
   */
  canHold: boolean;
  /**
   * An order the client pays against, until `payBy` (gateways may keep it
   * open a little longer; a late payment still reaches Siddhesh as a
   * request). Held payments go back by themselves after `holdForMinutes`.
   * `returnUrl`: the booking's page, for when the gateway has to leave the
   * site (a bank page inside an app's browser).
   */
  createOrder: (input: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
    holdForMinutes: number;
    payBy: string;
    customer: { name: string; email: string; phone: string };
    returnUrl: string;
  }) => Promise<{ orderId: string }>;
  /** Charges a held payment (when Siddhesh confirms). Never called when `canHold` is false. */
  capture: (paymentId: string, amountPaise: number) => Promise<void>;
  /** Gives back part or all of a charged payment (some gateways refund by order, so both ids come). */
  refund: (payment: { orderId: string; paymentId: string }, amountPaise: number, notes: Record<string, string>) => Promise<ProviderRefund>;
  /** Every attempt against an order: the gateway's own word when its webhook is late or missing. */
  attempts: (orderId: string) => Promise<PaymentAttempt[]>;
  /** What the browser needs to open the gateway's payment window for an order. */
  checkout: (orderId: string) => Promise<CheckoutSession>;
  /**
   * The payment window's result as the browser handed it over, checked (a
   * signature, or asking the gateway). Null when it can't be trusted.
   * `captured`: the money was charged already (a gateway that can't hold).
   */
  verifyResult: (result: Record<string, string>) => Promise<{ orderId: string; paymentId: string; method?: string | null; captured?: boolean } | null>;
  /** A webhook call, checked; null when it isn't really from the gateway. */
  parseWebhook: (raw: string, header: (name: string) => string | undefined) => Promise<PaymentEvent[] | null>;
};
