import { describe, expect, it } from "vitest";
import { looksLikeEmail, problemOf, safeNext } from "./auth";
import { birthFromJson, birthToJson } from "./birth-json";

describe("safeNext", () => {
  it("allows only pages on this site", () => {
    expect(safeNext("/en/kundli/#n=Asha&d=1990-05-12")).toBe("/en/kundli/#n=Asha&d=1990-05-12");
    expect(safeNext("https://evil.example/")).toBeNull();
    expect(safeNext("//evil.example/")).toBeNull();
    expect(safeNext("/\\evil.example")).toBeNull();
    expect(safeNext("javascript:alert(1)")).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
});

describe("problemOf", () => {
  it("turns Supabase errors into messages the page can show", () => {
    expect(problemOf({ status: 429, code: "over_email_send_rate_limit" })).toBe("rateLimited");
    expect(problemOf({ status: 403, code: "otp_expired" })).toBe("badCode");
    expect(problemOf({ status: 400, code: "email_address_invalid" })).toBe("invalidEmail");
    expect(problemOf({ status: 400, code: "provider_disabled" })).toBe("unavailable");
    expect(problemOf(new TypeError("Failed to fetch"))).toBe("network");
    expect(problemOf({ status: 500, code: "unexpected_failure" })).toBe("generic");
  });
});

describe("looksLikeEmail", () => {
  it("catches obvious typos before asking Supabase", () => {
    expect(looksLikeEmail(" asha@example.com ")).toBe(true);
    expect(looksLikeEmail("asha@example")).toBe(false);
    expect(looksLikeEmail("asha example.com")).toBe(false);
  });
});

describe("birth details as JSON", () => {
  const birth = {
    name: "Asha",
    date: "1990-05-12",
    time: "14:30",
    place: { name: "Pune", latitude: 18.52, longitude: 73.86, timeZone: "Asia/Kolkata" },
  };

  it("round-trips", () => {
    expect(birthFromJson(birthToJson(birth))).toEqual(birth);
  });

  it("rejects anything that isn't a complete, valid set", () => {
    expect(birthFromJson({ ...birth, time: "2:30" })).toBeNull();
    expect(birthFromJson({ ...birth, place: { ...birth.place, timeZone: "Mars/Olympus" } })).toBeNull();
    expect(birthFromJson({ ...birth, place: { ...birth.place, latitude: 300 } })).toBeNull();
    expect(birthFromJson(null)).toBeNull();
  });
});
