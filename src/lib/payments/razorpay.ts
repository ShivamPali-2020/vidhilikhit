import { themeConfig } from "@/config/theme.config";
import type { CheckoutOptions, CheckoutOutcome } from "./checkout";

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
 * Opens Razorpay's window and waits until the client pays or closes it. With
 * retries on, the window stays open after a failed attempt, so a later
 * success still ends as paid; closing it after a failure reports Razorpay's reason.
 */
export const openRazorpay = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  const session = options.session;
  if (session.provider !== "razorpay") throw new Error("checkout_unavailable");
  await loadCheckout();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error("checkout_unavailable");
  return new Promise<CheckoutOutcome>((resolve) => {
    let failure: string | null = null;
    const checkout = new Razorpay({
      key: session.publicKey,
      order_id: session.orderId,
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
        resolve({
          kind: "paid",
          result: {
            razorpay_payment_id: result.razorpay_payment_id,
            razorpay_order_id: result.razorpay_order_id,
            razorpay_signature: result.razorpay_signature,
          },
        }),
      modal: { ondismiss: () => resolve({ kind: "dismissed", failure }), confirm_close: true },
    });
    checkout.on("payment.failed", (response) => {
      failure = response.error?.description?.trim() || "";
    });
    checkout.open();
  });
};
