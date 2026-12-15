import { getPublicEnv } from "@/config/env";
import type { PaymentProblemRequest } from "@/types";

/**
 * What only the browser sees about a payment window, for Insights → Payment
 * problems (docs/dashboard/SKILL.md): closed without paying, or never opened.
 * Sent with `sendBeacon` (no waiting, no CORS preflight); never throws. The
 * journey's tracking is in `tracker.ts`.
 */
const beacon = (path: string, body: object): void => {
  try {
    const url = `${getPublicEnv().apiUrl}${path}`;
    const blob = new Blob([JSON.stringify(body)], { type: "text/plain" });
    if (navigator.sendBeacon?.(url, blob)) return;
    void fetch(url, { method: "POST", body: blob, keepalive: true, mode: "no-cors" }).catch(() => undefined);
  } catch {
    // Reporting never gets in the way.
  }
};

/** Tells the backend the payment window closed without paying, or never opened (Insights → Payment problems). */
export const reportPaymentProblem = (problem: Omit<PaymentProblemRequest, "attempt"> & { attempt?: string }): void => {
  const attempt = problem.attempt ?? (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  beacon("/payments/problem", { ...problem, attempt, reason: problem.reason?.slice(0, 200) });
};
