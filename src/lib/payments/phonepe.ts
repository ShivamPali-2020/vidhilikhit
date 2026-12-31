import type { CheckoutOptions, CheckoutOutcome } from "./checkout";

/**
 * PhonePe's payment window: its checkout script opens the order's PhonePe
 * page in an iframe over the booking page. The script loads only when the
 * client presses Pay; the order already carries the amount, so the window
 * needs only the order's page (`tokenUrl`). It hands back no signature, only
 * that the client finished or cancelled: the backend asks PhonePe how the
 * order stands (`POST /bookings/verify` with the order id).
 */

/** What PhonePe's window says when it closes: the client cancelled, or the payment ended (paid or not). */
type PhonePeOutcome = "USER_CANCEL" | "CONCLUDED" | string;

declare global {
  interface Window {
    PhonePeCheckout?: {
      transact: (options: { tokenUrl: string; type: "IFRAME"; callback: (response: PhonePeOutcome) => void }) => void;
      closePage: () => void;
    };
  }
}

const SCRIPT = "https://mercury.phonepe.com/web/bundle/checkout.js";

let loading: Promise<void> | null = null;

/** The pages opened with the script now loaded: it refuses to open one twice ("Token URL should be unique each time!"). */
const opened = new Set<string>();

/** Forgets the loaded script, so the next `loadScript` runs a new copy that hasn't opened any page yet. The old copy still hears the window's messages and logs an error for them; only the new one answers. */
const dropScript = () => {
  document.querySelectorAll(`script[src="${SCRIPT}"]`).forEach((script) => script.remove());
  delete window.PhonePeCheckout;
  loading = null;
  opened.clear();
};

/** Loads the checkout script once. */
const loadScript = (): Promise<void> => {
  if (window.PhonePeCheckout) return Promise.resolve();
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
 * Opens PhonePe's window and waits until it closes. "Concluded" (whatever the
 * outcome) goes to the backend to check; a cancel counts as dismissed without
 * a reason, so the booking page takes one quiet look in case a UPI payment
 * went through anyway. Paying again opens the same order's page, so nobody
 * can pay twice; the script would refuse it, so it's loaded afresh first.
 */
export const openPhonePe = async (options: CheckoutOptions): Promise<CheckoutOutcome> => {
  const session = options.session;
  if (session.provider !== "phonepe") throw new Error("checkout_unavailable");
  if (opened.has(session.tokenUrl)) dropScript();
  await loadScript();
  const checkout = window.PhonePeCheckout;
  if (!checkout) throw new Error("checkout_unavailable");
  opened.add(session.tokenUrl);
  const response = await new Promise<PhonePeOutcome>((resolve) => {
    checkout.transact({ tokenUrl: session.tokenUrl, type: "IFRAME", callback: resolve });
  });
  if (response === "CONCLUDED") return { kind: "paid", result: { order_id: session.orderId } };
  return { kind: "dismissed", failure: null };
};
