import type { PaymentProviderId } from "../../../../src/types/api.ts";
import type { BackendEnv } from "../env.ts";
import type { Fetch } from "../http.ts";
import type { PaymentProvider } from "./provider.ts";
import { createRazorpay } from "./razorpay.ts";

export { PaymentError, type PaymentAttempt, type PaymentEvent, type PaymentProvider, type ProviderRefund } from "./provider.ts";

/** Every gateway the backend knows. A new one: its file, an entry here, its id in `PaymentProviderId`. */
const PROVIDERS: Record<PaymentProviderId, (env: BackendEnv, fetcher: Fetch) => PaymentProvider> = {
  razorpay: createRazorpay,
};

/**
 * The gateway new orders use (`PAYMENT_PROVIDER`, Razorpay by default). An
 * id the backend doesn't know counts as not set up, so no order is made
 * with the wrong gateway.
 */
export const createPaymentProvider = (env: BackendEnv, fetcher: Fetch): PaymentProvider => {
  const provider = providerById(env, fetcher, env.paymentProvider);
  if (provider) return provider;
  console.error(`unknown PAYMENT_PROVIDER "${env.paymentProvider}"; payments are off`);
  return { ...createRazorpay(env, fetcher), configured: false };
};

/**
 * A gateway by id, for orders made with it: a payment keeps the gateway it
 * was made with (`payments.provider`), so switching gateways never strands
 * an order still waiting to be confirmed or refunded.
 */
export const providerById = (env: BackendEnv, fetcher: Fetch, id: string): PaymentProvider | null =>
  isProviderId(id) ? PROVIDERS[id](env, fetcher) : null;

/** Whether a gateway id is one the backend knows. */
export const isProviderId = (id: string): id is PaymentProviderId => Object.hasOwn(PROVIDERS, id);
