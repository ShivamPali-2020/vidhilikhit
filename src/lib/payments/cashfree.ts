import type { CheckoutOptions, CheckoutOutcome } from "./checkout";

/**
 * Cashfree's payment window (their JS SDK v3, as a popup over the page). Its
 * script loads only when the client presses Pay; the order already carries
 * the client's details and the amount, so the window needs only the order's
 * payment session. It hands back no signature: the backend asks Cashfree how
 * the order stands (`POST /bookings/verify` with the order id).
 */

type CashfreeResult = {
  error?: { message?: string; code?: string } | boolean;
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
};

type CashfreeInstance = { checkout: (options: { paymentSessionId: string; redirectTarget: "_modal" }) => Promise<CashfreeResult> };

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => CashfreeInstance;
  }
}

const SCRIPT = "https://sdk.cashfree.com/js/v3/cashfree.js";

let loading: Promise<void> | null = null;

/** Loads the SDK's script once. */
const loadSdk = (): Promise<void> => {
  if (window.Cashfree) return Promise.resolve();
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
 * Opens Cashfree's window and waits until it closes. A finished payment
 * (whatever its outcome) goes to the backend to check; closing it, or an
 * error inside it, counts as dismissed without a reason, so the booking page
 * takes one quiet look in case a UPI payment went through anyway. Inside an
 * app's own browser Cashfree may move to the bank's page instead and come
 * back to the booking's page (the order's return address).
 */
export const openCashfree = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  const session = options.session;
  if (session.provider !== "cashfree") throw new Error("checkout_unavailable");
  await loadSdk();
  if (!window.Cashfree) throw new Error("checkout_unavailable");
  const result = await window.Cashfree({ mode: session.mode }).checkout({ paymentSessionId: session.sessionId, redirectTarget: "_modal" });
  if (result.paymentDetails) return { kind: "paid", result: { order_id: session.orderId } };
  return { kind: "dismissed", failure: null };
};
