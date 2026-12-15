import { describe, expect, it } from "vitest";
import { phoneDraft } from "@/lib/phone/phone";
import { phoneToBook, profileGaps, requestGaps, savedPhoneOf } from "./credit-booking";

describe("booking with a credit from the account", () => {
  it("uses the number typed on the form when the profile has none (it used to be dropped, so nothing could be sent)", () => {
    expect(savedPhoneOf("")).toBeNull();
    expect(savedPhoneOf(null)).toBeNull();
    expect(phoneToBook(savedPhoneOf(""), phoneDraft("+919876543210"))).toBe("+919876543210");
    // Nothing typed yet, or not a whole number: still missing.
    expect(phoneToBook(null, phoneDraft(""))).toBeNull();
    expect(phoneToBook(null, phoneDraft("98765"))).toBeNull();
    // A saved number wins.
    expect(phoneToBook(savedPhoneOf("+919800000000"), phoneDraft("+919876543210"))).toBe("+919800000000");
  });

  it("says what the profile lacks for this consultation", () => {
    expect(profileGaps("birth", { phone: null, birth: null })).toEqual(["phone", "birth"]);
    expect(profileGaps("couple", { phone: "+919876543210", birth: null })).toEqual(["birth"]);
    expect(profileGaps("property", { phone: null, birth: null })).toEqual(["phone"]);
    expect(profileGaps("birth", { phone: "+919876543210", birth: { date: "1994-08-15" } })).toEqual([]);
  });

  it("lists what's still missing when Send is pressed, in the form's order", () => {
    const all = { slot: "2026-11-03T04:30:00.000Z", birth: true, partner: true, address: true, question: true, answers: true, phone: true };
    expect(requestGaps({ ...all, asks: "birth" })).toEqual([]);
    expect(requestGaps({ ...all, asks: "birth", slot: null, birth: false, phone: false })).toEqual(["time", "birth", "phone"]);
    expect(requestGaps({ ...all, asks: "couple", partner: false })).toEqual(["partner"]);
    expect(requestGaps({ ...all, asks: "property", address: false })).toEqual(["address"]);
    expect(requestGaps({ ...all, asks: "question", question: false })).toEqual(["question"]);
    expect(requestGaps({ ...all, asks: null, answers: false })).toEqual(["answers"]);
  });
});
