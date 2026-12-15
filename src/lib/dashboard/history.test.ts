import { describe, expect, it } from "vitest";
import dashboard from "@/content/dashboard.json";
import { historyTone } from "./history";

describe("historyTone: how each history step shows", () => {
  it("marks every failure as failed", () => {
    for (const kind of ["payment_failed", "capture_failed", "refund_failed", "order_failed", "refund_owed"]) expect(historyTone(kind), kind).toBe("failed");
  });

  it("marks steps forward as done, and where things stopped as ended", () => {
    for (const kind of ["payment_received", "confirmed", "confirmed_new_time", "paid_link", "completed", "refund_processed", "refund_by_hand"]) expect(historyTone(kind), kind).toBe("done");
    for (const kind of ["declined", "auto_declined", "cancelled_by_client", "cancelled_by_owner", "hold_expired", "payment_released", "time_taken"]) {
      expect(historyTone(kind), kind).toBe("ended");
    }
  });

  it("shows the rest, and kinds it doesn't know, as plain steps", () => {
    for (const kind of ["payment_authorized", "rescheduled", "meet_added", "details_changed", "reminder_sent", "review_asked", "made_by_owner", "refunded_by_owner", "contact_updated", "refund_by_hand_changed", "refund_by_hand_removed", "refund_not_owed", "something_new"]) {
      expect(historyTone(kind), kind).toBe("step");
    }
  });

  it("only failures are red: no kind with a line in the dashboard is called failed by mistake", () => {
    const failed = Object.keys(dashboard.booking.history.kinds).filter((kind) => historyTone(kind) === "failed");
    expect(failed.sort()).toEqual(["capture_failed", "order_failed", "payment_failed", "refund_failed", "refund_owed"]);
  });
});
