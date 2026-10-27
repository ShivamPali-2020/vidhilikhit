import { describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site.config";
import { PHONE_COUNTRIES } from "./countries";
import { completePhone, digitsHint, emptyPhone, flagOf, phoneDraft, splitInternational } from "./phone";

describe("country list", () => {
  it("has every country once, with a code and mobile lengths", () => {
    const isos = PHONE_COUNTRIES.map(([iso]) => iso);
    expect(new Set(isos).size).toBe(isos.length);
    for (const [iso, code, , lengths] of PHONE_COUNTRIES) {
      expect(iso, iso).toMatch(/^[A-Z]{2}$/);
      expect(code, iso).toMatch(/^[1-9]\d{0,2}$/);
      expect(lengths.length, iso).toBeGreaterThan(0);
    }
  });

  it("never has a calling code that starts another one (so the first match is the only one)", () => {
    const codes = [...new Set(PHONE_COUNTRIES.map(([, code]) => code))];
    for (const code of codes) {
      expect(codes.filter((other) => other !== code && other.startsWith(code)), code).toEqual([]);
    }
  });

  it("knows the default and popular countries from the site config", () => {
    const isos = new Set(PHONE_COUNTRIES.map(([iso]) => iso));
    for (const iso of [siteConfig.phoneCountries.default, ...siteConfig.phoneCountries.popular]) expect(isos.has(iso), iso).toBe(true);
  });
});

describe("completePhone", () => {
  const india = (number: string) => completePhone({ country: "IN", number });

  it("saves an Indian mobile number however it was typed", () => {
    expect(india("98765 43210")).toBe("+919876543210");
    expect(india("098765-43210")).toBe("+919876543210");
    expect(india("91 98765 43210")).toBe("+919876543210");
  });

  it("saves nothing for an empty field", () => {
    expect(india("")).toBe("");
    expect(india("  ")).toBe("");
  });

  it("refuses a number of the wrong length", () => {
    expect(india("98765")).toBeNull();
    expect(india("98765 432100")).toBeNull();
  });

  it("uses the chosen country's code and drops the trunk 0 people type at home", () => {
    expect(completePhone({ country: "GB", number: "07700 900123" })).toBe("+447700900123");
    expect(completePhone({ country: "AE", number: "050 123 4567" })).toBe("+971501234567");
    expect(completePhone({ country: "US", number: "(415) 555-0132" })).toBe("+14155550132");
  });
});

describe("splitInternational", () => {
  it("finds the country from a typed or pasted code", () => {
    expect(splitInternational("+44 7700 900123")).toEqual({ country: "GB", number: "7700900123" });
    expect(splitInternational("0091 98765 43210")).toEqual({ country: "IN", number: "9876543210" });
    expect(splitInternational("+971")).toEqual({ country: "AE", number: "" });
  });

  it("keeps the chosen country when it shares the code, else takes the main one", () => {
    expect(splitInternational("+1 416 555 0132", "CA")).toEqual({ country: "CA", number: "4165550132" });
    expect(splitInternational("+1 416 555 0132", "IN")).toEqual({ country: "US", number: "4165550132" });
  });

  it("leaves text without a code (or an unfinished one) alone", () => {
    expect(splitInternational("98765 43210")).toBeNull();
    expect(splitInternational("+")).toBeNull();
    expect(splitInternational("+9")).toBeNull();
  });
});

describe("phoneDraft", () => {
  it("splits a saved number into country and number, written the local way", () => {
    expect(phoneDraft("+919876543210")).toEqual({ country: "IN", number: "98765 43210" });
    expect(phoneDraft("+447700900123")).toEqual({ country: "GB", number: "7700900123" });
  });

  it("puts an older number saved without a code on the default country", () => {
    expect(phoneDraft("98765 43210")).toEqual({ country: "IN", number: "98765 43210" });
    expect(phoneDraft("")).toEqual(emptyPhone());
  });
});

describe("helpers", () => {
  it("draws flags and digit hints", () => {
    expect(flagOf("IN")).toBe("🇮🇳");
    expect(digitsHint("IN")).toBe("10");
    expect(digitsHint("IT")).toBe("9–10");
  });
});
