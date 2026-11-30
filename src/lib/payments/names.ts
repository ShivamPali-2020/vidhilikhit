import publishedPayments from "@/generated/payments.json";
import type { PaymentProviderId } from "@/types";

/** Each gateway's own name (a brand, the same in every language). */
const NAMES: Record<PaymentProviderId, string> = { razorpay: "Razorpay", cashfree: "Cashfree", phonepe: "PhonePe" };

/** Whether an id is a gateway the website knows. */
export const isGatewayId = (id: unknown): id is PaymentProviderId => typeof id === "string" && Object.hasOwn(NAMES, id);

/** A gateway's name from its id (`payments.provider`); an unknown id as it is. */
export const gatewayName = (id: string): string => (isGatewayId(id) ? NAMES[id] : id);

/**
 * Gateways the website names to clients ("Secure payments by PhonePe", with
 * its mark): only PhonePe, the owners' choice (November 2026). With another
 * gateway in use, the footer and pay step keep "Secure online payments".
 */
const TRUST_GATEWAYS: readonly PaymentProviderId[] = ["phonepe"];

/** The gateway to name to clients, when it's one of `TRUST_GATEWAYS`; otherwise none. */
export const trustGateway = (id: PaymentProviderId | null | undefined): PaymentProviderId | null => (id && TRUST_GATEWAYS.includes(id) ? id : null);

/**
 * The gateway new orders used when this build ran (`scripts/content.mjs`,
 * `src/generated/payments.json`), or null when the backend's secret decides.
 * The footer names it; the pay step names the one its quote says (live).
 */
export const PUBLISHED_GATEWAY: PaymentProviderId | null = ((value: unknown) => (isGatewayId(value) ? value : null))((publishedPayments as { gateway?: unknown }).gateway);
