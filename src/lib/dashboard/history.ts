/**
 * How each step of a booking's history shows in the dashboard's stepper
 * (`BookingHistory.tsx`):
 * - `failed`: something went wrong (red, with "Failed" and the reason beside it);
 * - `done`: a step that moved the booking forward (green tick);
 * - `ended`: the booking or its payment stopped there (grey);
 * - `step`: everything else (a gold dot).
 */
export type HistoryTone = "failed" | "done" | "ended" | "step";

const TONES: Record<string, HistoryTone> = {
  payment_failed: "failed",
  capture_failed: "failed",
  refund_failed: "failed",
  order_failed: "failed",
  // The gateway refused a refund: it's to send by hand.
  refund_owed: "failed",

  payment_received: "done",
  confirmed: "done",
  confirmed_new_time: "done",
  paid_link: "done",
  completed: "done",
  refund_processed: "done",
  refund_by_hand: "done",

  declined: "ended",
  auto_declined: "ended",
  cancelled_by_client: "ended",
  cancelled_by_owner: "ended",
  hold_expired: "ended",
  payment_released: "ended",
  time_taken: "ended",
};

/** A history kind's tone; a kind not listed (or new) is a plain step. */
export const historyTone = (kind: string): HistoryTone => TONES[kind] ?? "step";
