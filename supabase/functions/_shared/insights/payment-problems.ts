import { paymentCategory, type PaymentProblemKind } from "../../../../src/lib/insights/payment-problems.ts";
import type { PaymentAttempt } from "../payments/index.ts";
import type { createDb } from "../supabase.ts";

type Db = ReturnType<typeof createDb>;

/** One failed try to pay, as the gateway (or the browser) told it. */
export type PaymentProblem = {
  kind: PaymentProblemKind;
  bookingId?: string | null;
  orderId?: string | null;
  email: string;
  provider: string | null;
  /** The gateway's payment id, or the browser's or backend's own id for a try the gateway never saw. */
  attempt: string;
  method?: string | null;
  code?: string | null;
  reason?: string | null;
  source?: string | null;
  amountPaise?: number | null;
};

/**
 * Payment problems for Insights (docs/dashboard/SKILL.md → Insights → Payment
 * problems): every failed try, noted once (`note_payment_failure()` ignores a
 * try it already has, so the webhook and the payment check may both report
 * it), with the gateway's code and words and a plain category. Never throws:
 * noting a problem mustn't stop a payment from being handled.
 */
export const createPaymentProblems = (db: Db) => {
  const note = async (problem: PaymentProblem): Promise<boolean> => {
    if (!problem.bookingId === !problem.orderId) return false;
    try {
      return await db.rpc<boolean>("note_payment_failure", {
        p_kind: problem.kind,
        p_booking: problem.bookingId ?? null,
        p_order: problem.orderId ?? null,
        p_email: problem.email,
        p_provider: problem.provider ?? "",
        p_attempt: problem.attempt,
        p_method: problem.method ?? null,
        p_code: problem.code ?? null,
        p_reason: problem.reason ?? null,
        p_source: problem.source ?? null,
        p_category: paymentCategory(problem),
        p_amount: problem.amountPaise ?? null,
      });
    } catch (error) {
      console.error("payment problem not noted", error);
      return false;
    }
  };

  return {
    note,

    /** Every failed attempt the gateway lists for an order (each noted once). */
    noteAttempts: async (attempts: PaymentAttempt[], subject: Omit<PaymentProblem, "kind" | "attempt" | "method" | "code" | "reason" | "source">) => {
      for (const attempt of attempts.filter((item) => item.status === "failed")) {
        await note({
          ...subject,
          kind: "error",
          attempt: attempt.id,
          method: attempt.method,
          code: attempt.failureCode ?? null,
          reason: attempt.failureReason,
          source: attempt.failureSource ?? null,
          amountPaise: attempt.amountPaise ?? subject.amountPaise ?? null,
        });
      }
    },
  };
};

export type PaymentProblems = ReturnType<typeof createPaymentProblems>;
