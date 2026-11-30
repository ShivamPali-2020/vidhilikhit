import type { PaymentProviderId } from "../../../../src/types/api.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import type { PaymentProvider } from "./provider.ts";
import { createCashfree } from "./cashfree.ts";
import { createPhonePe } from "./phonepe.ts";
import { createRazorpay } from "./razorpay.ts";

export { PaymentError, type Charged, type CheckoutPage, type PaymentAttempt, type PaymentEvent, type PaymentProvider, type ProviderRefund } from "./provider.ts";

/** Every gateway the backend knows. A new one: its file, an entry here, its id in `PaymentProviderId`. */
const PROVIDERS: Record<PaymentProviderId, (env: BackendEnv, fetcher: Fetch, now?: () => number) => PaymentProvider> = {
  cashfree: createCashfree,
  razorpay: createRazorpay,
  phonepe: createPhonePe,
};

/**
 * The gateway new orders use (`PAYMENT_PROVIDER`: Cashfree by default, Razorpay or PhonePe). An
 * id the backend doesn't know counts as not set up, so no order is made
 * with the wrong gateway.
 */
export const createPaymentProvider = (env: BackendEnv, fetcher: Fetch, now?: () => number): PaymentProvider => {
  const provider = providerById(env, fetcher, env.paymentProvider, now);
  if (provider) return provider;
  console.error(`unknown PAYMENT_PROVIDER "${env.paymentProvider}"; payments are off`);
  return { ...createCashfree(env, fetcher), configured: false };
};

/**
 * A gateway by id, for orders made with it: a payment keeps the gateway it
 * was made with (`payments.provider`), so switching gateways never strands
 * an order still waiting to be confirmed or refunded.
 */
export const providerById = (env: BackendEnv, fetcher: Fetch, id: string, now?: () => number): PaymentProvider | null =>
  isProviderId(id) ? PROVIDERS[id](env, fetcher, now) : null;

/** Every gateway the backend knows, in the order the dashboard lists them. */
export const PROVIDER_IDS = Object.keys(PROVIDERS) as PaymentProviderId[];

/** Whether a gateway id is one the backend knows. */
export const isProviderId = (id: string): id is PaymentProviderId => Object.hasOwn(PROVIDERS, id);
