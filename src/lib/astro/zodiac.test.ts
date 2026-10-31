import { describe, expect, it } from "vitest";
import { at } from "@/lib/utils/at";
import { activePeriod, vimshottari } from "./dasha";
import { dignityOf, houseFrom, nakshatraOf, navamsaOf, rashiOf } from "./zodiac";

describe("signs and nakshatras", () => {
  it("places longitudes in signs, nakshatras and padas", () => {
    expect(rashiOf(359.99)).toBe(11);
    expect(nakshatraOf(0)).toMatchObject({ index: 0, pada: 1 });
    expect(nakshatraOf(13.3334)).toMatchObject({ index: 1, pada: 1 });
    expect(nakshatraOf(359.9)).toMatchObject({ index: 26, pada: 4 });
  });

  it("counts navamsas from the right starting sign", () => {
    expect(navamsaOf(0)).toBe(0); // Aries starts from Aries
    expect(navamsaOf(30)).toBe(9); // Taurus (earth) starts from Capricorn
    expect(navamsaOf(60)).toBe(6); // Gemini (air) starts from Libra
    expect(navamsaOf(90)).toBe(3); // Cancer (water) starts from Cancer
    expect(navamsaOf(29.99)).toBe(8); // last navamsa of Aries is Sagittarius
  });

  it("counts whole-sign houses and dignities", () => {
    expect(houseFrom(10, 1)).toBe(4);
    expect(dignityOf("sun", 0)).toBe("exalted");
    expect(dignityOf("sun", 6)).toBe("debilitated");
    expect(dignityOf("mars", 7)).toBe("own");
    expect(dignityOf("venus", 4)).toBe("none");
  });
});

describe("Vimshottari dasha", () => {
  const birth = new Date("2000-01-01T00:00:00Z");

  it("starts with the nakshatra lord and spends the elapsed part before birth", () => {
    // Moon halfway through Bharani (Venus, 20 years): 10 years of Venus remain.
    const dasha = vimshottari(13.3333 + 6.6667, birth, 365.25);
    expect(dasha.map((period) => period.lord).slice(0, 3)).toEqual(["venus", "sun", "moon"]);
    const remaining = (new Date(at(dasha, 0).end).getTime() - birth.getTime()) / (365.25 * 86_400_000);
    expect(remaining).toBeCloseTo(10, 2);
  });

  it("covers 120 years with antardashas that fill each mahadasha", () => {
    const dasha = vimshottari(100, birth, 365.25);
    const years =
      (new Date(at(dasha, 8).end).getTime() - new Date(at(dasha, 0).start).getTime()) / (365.25 * 86_400_000);
    expect(years).toBeCloseTo(120, 6);
    for (const maha of dasha) {
      expect(at(maha.antardashas, 0).lord).toBe(maha.lord);
      expect(at(maha.antardashas, 0).start).toBe(maha.start);
      expect(Math.abs(new Date(at(maha.antardashas, 8).end).getTime() - new Date(maha.end).getTime())).toBeLessThan(5);
    }
    expect(activePeriod(dasha, birth)).toBe(at(dasha, 0));
  });
});
