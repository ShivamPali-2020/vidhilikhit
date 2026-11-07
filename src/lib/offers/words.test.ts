import { describe, expect, it } from "vitest";
import ui from "@/content/en/ui.json";
import type { PublicOffer } from "@/types";
import { codeWords, savingWords } from "./words";

const labels = ui.offers;
const offer = (patch: Partial<PublicOffer>): PublicOffer => ({
  id: "o1",
  name: "Diwali offer",
  kind: "code",
  code: "DIWALI",
  discount: { type: "percent", percent: 20, maxDiscountPaise: null },
  services: null,
  appliesTo: "all",
  endsAt: null,
  banner: true,
  prices: {},
  ...patch,
});

describe("an offer's badge", () => {
  it("says what the consultation saves, by the offer's own terms", () => {
    expect(savingWords(329900, 263900, { type: "percent", percent: 20, maxDiscountPaise: null }, labels, "en")).toBe("20% off");
    expect(savingWords(329900, 279900, { type: "flat", flatPaise: 50000 }, labels, "en")).toBe("₹500 off");
    expect(savingWords(329900, 0, { type: "percent", percent: 100, maxDiscountPaise: null }, labels, "en")).toBe("Free");
  });

  it("never claims more than it saves: a capped percent shows the amount; without terms the percent rounds down", () => {
    expect(savingWords(1559900, 1499900, { type: "percent", percent: 20, maxDiscountPaise: 60000 }, labels, "en")).toBe("₹600 off");
    expect(savingWords(329900, 279900, null, labels, "en")).toBe("15% off");
    expect(savingWords(329900, 329900, null, labels, "en")).toBeNull();
  });

  it("names a banner code that lowers this consultation's price", () => {
    expect(codeWords([offer({})], "career-consultation", 329900, labels, "en")).toBe("20% off with code DIWALI");
    expect(codeWords([offer({ services: ["vastu-shastra-consultation"] })], "career-consultation", 329900, labels, "en")).toBeNull();
    expect(codeWords([offer({ kind: "sale", code: null })], "career-consultation", 329900, labels, "en")).toBeNull();
  });
});
