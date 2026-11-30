import type { CheckoutSession, PaymentProviderId } from "@/types";

/**
 * The payment window, whichever gateway the backend chose: the order says
 * which (`CheckoutSession.provider`), and its adapter loads that gateway's
 * script on demand. A new gateway is one more adapter in `OPENERS`, matching
 * its backend provider (`supabase/functions/_shared/payments/`).
 */

/**
 * How the payment window ended: paid (with the gateway's result, which the
 * backend checks), or closed by the client; `failure` is the gateway's
 * reason when an attempt failed before they closed it.
 */
export type CheckoutOutcome = { kind: "paid"; result: Record<string, string> } | { kind: "dismissed"; failure: string | null };

export type CheckoutOptions = {
  session: CheckoutSession;
  amountPaise: number;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  /** The window closes itself when the held time runs out (gateways that can). */
  timeoutSeconds: number;
};

const OPENERS: Record<PaymentProviderId, () => Promise<(options: CheckoutOptions) => Promise<CheckoutOutcome>>> = {
  razorpay: async () => (await import("./razorpay")).openRazorpay,
  cashfree: async () => (await import("./cashfree")).openCashfree,
  phonepe: async () => (await import("./phonepe")).openPhonePe,
};

/** Opens the gateway's window for an order and waits until the client pays or closes it. Throws if it can't load. */
export const openCheckout = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  const load = OPENERS[options.session.provider];
  if (!load) throw new Error("checkout_unavailable");
  return (await load())(options);
};
