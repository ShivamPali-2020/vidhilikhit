import type { DirectPaymentMethod } from "../../types/database.ts";

/**
 * How money paid to Siddhesh directly can come, in the order the dashboard
 * offers them (`bookings.paid_via`; the database checks the same list).
 */
export const DIRECT_PAYMENT_METHODS = ["upi", "bank_transfer", "cash", "card", "other"] as const satisfies readonly DirectPaymentMethod[];

/** The longest reference kept (a UPI transaction id is 12 digits, a bank's up to ~22). */
export const REFERENCE_MAX = 100;

/** A typed reference as it's kept: trimmed, inner runs of spaces made one; null when empty. */
export const cleanReference = (value: string | undefined | null): string | null => {
  const cleaned = (value ?? "").trim().replace(/\s+/g, " ").slice(0, REFERENCE_MAX);
  return cleaned === "" ? null : cleaned;
};
