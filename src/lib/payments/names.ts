import type { PaymentProviderId } from "@/types";

/** Each gateway's own name (a brand, the same in every language). */
const NAMES: Record<PaymentProviderId, string> = { razorpay: "Razorpay", cashfree: "Cashfree" };

/** A gateway's name from its id (`payments.provider`); an unknown id as it is. */
export const gatewayName = (id: string): string => (Object.hasOwn(NAMES, id) ? NAMES[id as PaymentProviderId] : id);
