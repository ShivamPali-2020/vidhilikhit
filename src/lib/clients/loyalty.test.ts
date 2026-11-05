import { describe, expect, it } from "vitest";
import { LOYAL_SESSIONS, loyalEmails, loyaltyOf } from "./loyalty";

const NOW = Date.parse("2026-11-05T12:00:00Z");
const past = "2026-11-01T05:00:00Z";
const future = "2026-11-20T05:00:00Z";
const sessions = (email: string, count: number, status = "completed", endsAt = past) => Array.from({ length: count }, () => ({ email, status, endsAt }));

describe("Loyal", () => {
  it("comes with 10 sessions held, unless an owner decided", () => {
    expect(LOYAL_SESSIONS).toBe(10);
    expect(loyaltyOf(10, null)).toEqual({ loyal: true, by: "count" });
    expect(loyaltyOf(9, undefined)).toEqual({ loyal: false, by: "count" });
    expect(loyaltyOf(2, true)).toEqual({ loyal: true, by: "owner" });
    expect(loyaltyOf(25, false)).toEqual({ loyal: false, by: "owner" });
  });

  it("counts only sessions that took place, whatever the email's capitals", () => {
    const bookings = [
      ...sessions("asha@example.com", 6),
      ...sessions("Asha@Example.com", 4, "confirmed"),
      ...sessions("ravi@example.com", 9),
      ...sessions("ravi@example.com", 3, "confirmed", future),
      ...sessions("ravi@example.com", 5, "cancelled"),
      ...sessions("meera@example.com", 12),
    ];
    const overrides = new Map([
      ["meera@example.com", false],
      ["new@example.com", true],
    ]);
    expect([...loyalEmails(bookings, overrides, NOW)].sort()).toEqual(["asha@example.com", "new@example.com"]);
  });
});
