import type { CheckoutSession, PaymentProviderId } from "../../../../src/types/api.ts";

/**
 * The contract every payment gateway meets, so the booking code never talks
 * to one directly (`docs/booking-payments/SKILL.md` → Payment providers).
 * Razorpay (`razorpay.ts`), Cashfree (`cashfree.ts`) and PhonePe (`phonepe.ts`); another gateway is
 * one more file like them, listed in `index.ts` and picked with the
 * `PAYMENT_PROVIDER` secret.
 * The website's side is `src/lib/payments/`.
 */

/**
 * An offer the gateway applied at its own checkout, as it reports it (each
 * field when it says): its id there, code, title, description, its kind of
 * offer, and any cashback the client gets later (nothing taken off here).
 */
export type GatewayOffer = {
  id: string | null;
  code: string | null;
  title: string | null;
  description: string | null;
  type: string | null;
  cashbackPaise: number | null;
};

/**
 * What the client actually paid, when the gateway says: an offer at the
 * gateway (a Cashfree offer, a bank's instant discount at Razorpay) takes
 * some off the order's amount. `offer`: that offer, when the gateway names it.
 */
export type Charged = { amountPaise?: number | null; offer?: GatewayOffer | null };

/** One payment attempted against an order, in the gateway's words turned into ours. */
export type PaymentAttempt = Charged & {
  id: string;
  /** `created` = still in progress (e.g. a UPI request not answered yet). */
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  method: string | null;
  failureReason: string | null;
  /** The gateway's own code for a failure (e.g. Razorpay's `incorrect_pin`, Cashfree's `INSUFFICIENT_FUNDS`), and whom it blames (customer, bank, gateway…), when it says. */
  failureCode?: string | null;
  failureSource?: string | null;
  /** When it was attempted (ms since 1970), to find the latest failure. */
  createdAt: number;
};

/** A refund as the gateway reports it (when starting one, or in a webhook). */
export type ProviderRefund = { id: string; paymentId: string; amountPaise: number; status: "pending" | "processed" | "failed" };

/** What a webhook call means for us; a gateway's other events are `ignored`. */
export type PaymentEvent =
  | ({ kind: "authorized"; orderId: string; paymentId: string; method: string | null } & Charged)
  | ({ kind: "captured"; orderId: string; paymentId: string; method: string | null } & Charged)
  | { kind: "failed"; orderId: string; paymentId: string; reason: string | null; code?: string | null; source?: string | null; method?: string | null }
  | { kind: "refund"; refund: ProviderRefund }
  | { kind: "ignored" };

/**
 * A gateway's health, from a lightweight authenticated probe (no order made):
 * whether its keys are set, whether it's reachable with those keys accepted,
 * whether the keys take real money, and how long the probe took. `message` is
 * why it isn't ok (bad keys, unreachable), in the gateway's words when it has
 * them. For the dashboard's health card, so Siddhesh can switch gateways.
 */
export type ProviderHealth = {
  /** Reachable and the keys were accepted. */
  ok: boolean;
  /** Its keys are set at all (an unconfigured gateway is never `ok`). */
  configured: boolean;
  /** Its keys take real money (not test keys). */
  live: boolean;
  /** How long the probe took, milliseconds (0 when not configured). */
  latencyMs: number;
  /** Why it isn't ok, when it isn't. */
  message?: string | null;
};

/**
 * The gateway's own payment page for an order, for a gateway that gives it
 * only when the order is made (`pageOnce`): kept with the payment
 * (`payments.checkout_url`), and when the order stops taking payments.
 */
export type CheckoutPage = { url: string; expiresAt: string };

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
   * The gateway gives its payment page only when the order is made (PhonePe),
   * and the order stops taking payments soon after: `createOrder` returns the
   * page to keep, `checkout` needs it back, and a payment link opened after
   * it ran out gets a new order.
   */
  pageOnce: boolean;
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
  }) => Promise<{ orderId: string; page?: CheckoutPage }>;
  /** Charges a held payment (when Siddhesh confirms), for the amount the client authorized. Never called when `canHold` is false. */
  capture: (paymentId: string, amountPaise: number) => Promise<void>;
  /** Gives back part or all of a charged payment (some gateways refund by order, so both ids come). */
  refund: (payment: { orderId: string; paymentId: string }, amountPaise: number, notes: Record<string, string>) => Promise<ProviderRefund>;
  /** Every attempt against an order: the gateway's own word when its webhook is late or missing. */
  attempts: (orderId: string) => Promise<PaymentAttempt[]>;
  /**
   * How an order stands, for a `pageOnce` gateway: `open` (its page can be
   * opened again), `failed` (it takes no more payments, so paying again needs
   * a new order) or `paid`, with every attempt against it.
   */
  orderStatus?: (orderId: string) => Promise<{ state: "open" | "failed" | "paid"; attempts: PaymentAttempt[] }>;
  /** What the browser needs to open the gateway's payment window for an order (`page`: the one kept, for a `pageOnce` gateway). */
  checkout: (orderId: string, page?: CheckoutPage | null) => Promise<CheckoutSession>;
  /**
   * The payment window's result as the browser handed it over, checked (a
   * signature, or asking the gateway). Null when it can't be trusted.
   * `captured`: the money was charged already (a gateway that can't hold).
   */
  verifyResult: (result: Record<string, string>) => Promise<({ orderId: string; paymentId: string; method?: string | null; captured?: boolean } & Charged) | null>;
  /** A webhook call, checked; null when it isn't really from the gateway. */
  parseWebhook: (raw: string, header: (name: string) => string | undefined) => Promise<PaymentEvent[] | null>;
  /**
   * A lightweight authenticated probe (no order made, no money moved): is the
   * gateway reachable and are its keys accepted right now. For the dashboard's
   * health card. Never throws.
   */
  health: () => Promise<ProviderHealth>;
};
