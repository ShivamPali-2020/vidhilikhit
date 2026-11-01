import { themeConfig } from "@/config/theme.config";

/**
 * Razorpay Checkout (their payment window). Its script loads only when the
 * client presses Pay; the window then takes UPI, cards, net banking and
 * wallets, and hands back a signed result the backend checks.
 */

type RazorpaySuccess = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };

type RazorpayFailure = { error?: { description?: string } };

type RazorpayWindow = { open: () => void; on: (event: "payment.failed", handler: (response: RazorpayFailure) => void) => void };

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayWindow;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

let loading: Promise<void> | null = null;

/** Loads Checkout's script once. */
const loadCheckout = (): Promise<void> => {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("checkout_unavailable"));
    };
    document.head.append(script);
  });
  return loading;
};

/**
 * How the payment window ended: paid (with what the backend verifies), or
 * closed by the client; `failure` is Razorpay's reason when an attempt
 * failed before they closed it (with retries on, the window stays open after
 * a failure, so a later success still ends as `paid`).
 */
export type CheckoutOutcome =
  | { kind: "paid"; paymentId: string; orderId: string; signature: string }
  | { kind: "dismissed"; failure: string | null };

type CheckoutOptions = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  /** The window closes itself when the held time runs out. */
  timeoutSeconds: number;
};

/** Opens Razorpay's window for an order and waits until the client pays or closes it. Throws if it can't load. */
export const openCheckout = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  await loadCheckout();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error("checkout_unavailable");
  return new Promise<CheckoutOutcome>((resolve) => {
    let failure: string | null = null;
    const checkout = new Razorpay({
      key: options.keyId,
      order_id: options.orderId,
      amount: options.amountPaise,
      currency: "INR",
      name: options.name,
      description: options.description,
      image: `${window.location.origin}/email/mandala-gold.png`,
      prefill: options.prefill,
      theme: { color: themeConfig.brand.indigo },
      timeout: Math.max(60, Math.floor(options.timeoutSeconds)),
      retry: { enabled: true },
      handler: (result: RazorpaySuccess) =>
        resolve({ kind: "paid", paymentId: result.razorpay_payment_id, orderId: result.razorpay_order_id, signature: result.razorpay_signature }),
      modal: { ondismiss: () => resolve({ kind: "dismissed", failure }), confirm_close: true },
    });
    checkout.on("payment.failed", (response) => {
      failure = response.error?.description?.trim() || "";
    });
    checkout.open();
  });
};
