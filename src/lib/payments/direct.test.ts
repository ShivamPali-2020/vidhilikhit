import { describe, expect, it } from "vitest";
import { cleanReference, DIRECT_PAYMENT_METHODS, REFERENCE_MAX } from "./direct";

describe("payments made directly", () => {
  it("offers UPI first, and the methods the database accepts", () => {
    expect(DIRECT_PAYMENT_METHODS).toEqual(["upi", "bank_transfer", "cash", "card", "other"]);
  });

  it("keeps a reference trimmed, with single spaces, at most 100 characters; empty is none", () => {
    expect(cleanReference("  4123 4567\t\n8901 ")).toBe("4123 4567 8901");
    expect(cleanReference("NEFT/N123456789")).toBe("NEFT/N123456789");
    expect(cleanReference("x".repeat(150))).toHaveLength(REFERENCE_MAX);
    expect(cleanReference("   ")).toBeNull();
    expect(cleanReference(undefined)).toBeNull();
    expect(cleanReference(null)).toBeNull();
  });
});
