/**
 * Payment problems in plain words (docs/dashboard/SKILL.md → Insights →
 * Payment problems). Each failed try keeps the gateway's own code and words;
 * this puts it in one category Siddhesh can read at a glance. Shared by the
 * backend (which stores the category with the try) and the dashboard (which
 * names it). Relative imports only: the backend bundles this file.
 */

export const PAYMENT_PROBLEM_KINDS = ["error", "dropped", "not_opened"] as const;
export type PaymentProblemKind = (typeof PAYMENT_PROBLEM_KINDS)[number];

export const PAYMENT_CATEGORIES = ["wrong_pin", "balance", "declined", "cancelled", "timed_out", "limit", "gateway", "closed", "not_opened", "other"] as const;
export type PaymentCategory = (typeof PAYMENT_CATEGORIES)[number];

/** Checked in this order: the first that matches the gateway's code or words wins. */
const RULES: readonly [PaymentCategory, RegExp][] = [
  ["wrong_pin", /incorrect[_ ]?(pin|otp)|wrong[_ ]?(pin|otp)|invalid[_ ]?(pin|otp|mpin)|(pin|otp)[_ ](incorrect|invalid|wrong)|authentication[_ ]fail|otp[_ ](expired|failed)|3ds/],
  ["balance", /insufficient|balance|not enough (money|funds)|funds/],
  ["limit", /limit|exceed|frequency|velocity/],
  ["cancelled", /cancel|user[_ ]?dropped|dropped|declined by (the )?(user|customer|you)|(user|customer)[_ ](declined|rejected|cancelled)|rejected by (user|customer)|collect request (was )?declined|payment_declined_by_user/],
  ["timed_out", /time ?out|timed[_ ]?out|expired|took too long|not completed in time|pending too long/],
  ["gateway", /gateway|server|technical|unavailable|internal|network|issuer[_ ]down|bank[_ ]down|try again later|psp|service[_ ]error|unknown error|5\d\d/],
  ["declined", /declin|reject|bank|issuer|do not honou?r|risk|fraud|blocked|not (allowed|permitted|supported)|invalid[_ ](card|vpa|account)|card/],
];

/** One failed try's category, from what the gateway said. A closed window and a window that never opened have their own. */
export const paymentCategory = (problem: { kind: PaymentProblemKind; code?: string | null; reason?: string | null; source?: string | null }): PaymentCategory => {
  if (problem.kind === "dropped") return "closed";
  if (problem.kind === "not_opened") return "not_opened";
  const said = `${problem.code ?? ""} ${problem.reason ?? ""}`.toLowerCase().replace(/\s+/g, " ").trim();
  for (const [category, pattern] of RULES) if (said && pattern.test(said)) return category;
  if (problem.source?.toLowerCase() === "gateway") return "gateway";
  return "other";
};

/** What the browser reports (`POST /api/payments/problem`): its own id for the try, kept unique with a prefix. */
export const BROWSER_ATTEMPT = /^[A-Za-z0-9-]{8,60}$/;
