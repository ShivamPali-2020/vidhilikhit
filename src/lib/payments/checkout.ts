import { reportPaymentProblem } from "@/lib/insights/beacon";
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
  /** What's being paid, so a window closed without paying (or one that never opened) is noted for Insights. */
  report?: { bookingId: string } | { orderId: string };
};

const OPENERS: Record<PaymentProviderId, () => Promise<(options: CheckoutOptions) => Promise<CheckoutOutcome>>> = {
  razorpay: async () => (await import("./razorpay")).openRazorpay,
  cashfree: async () => (await import("./cashfree")).openCashfree,
  phonepe: async () => (await import("./phonepe")).openPhonePe,
};

/**
 * Opens the gateway's window for an order and waits until the client pays or
 * closes it. Throws if it can't load. With `report`, a window closed without
 * paying (and without the gateway's error, which the gateway reports itself)
 * or one that couldn't open is told to the backend (Insights → Payment problems).
 */
export const openCheckout = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  const { report } = options;
  try {
    const load = OPENERS[options.session.provider];
    if (!load) throw new Error("checkout_unavailable");
    const outcome = await (await load())(options);
    if (report && outcome.kind === "dismissed" && outcome.failure === null) reportPaymentProblem({ ...report, kind: "dropped" });
    return outcome;
  } catch (error) {
    if (report) reportPaymentProblem({ ...report, kind: "not_opened", reason: error instanceof Error ? error.message : "checkout_unavailable" });
    throw error;
  }
};
