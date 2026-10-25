import { describe, expect, it } from "vitest";
import { at } from "@/lib/utils/at";
import type { GrahaId, PlanetPosition } from "@/types";
import { manglikCheck } from "./manglik";
import { ashtakoota, milanTables } from "./milan";
import { dignityOf } from "./zodiac";

describe("Ashtakoota tables", () => {
  it("scores yonis symmetrically, with 0 for each pair of sworn enemies", () => {
    const { YONI_SCORES } = milanTables;
    YONI_SCORES.forEach((row, i) => row.forEach((score, j) => expect(score).toBe(at(at(YONI_SCORES, j), i))));
    YONI_SCORES.forEach((row, i) => expect(row[i]).toBe(4));
    // Horse–Buffalo, Elephant–Lion, Sheep–Monkey, Serpent–Mongoose, Dog–Deer, Cat–Rat, Cow–Tiger.
    for (const [a, b] of [
      [0, 8],
      [1, 13],
      [2, 11],
      [3, 12],
      [4, 10],
      [5, 6],
      [7, 9],
    ] as const)
      expect(at(at(YONI_SCORES, a), b)).toBe(0);
  });

  it("gives each gana and nadi nine nakshatras", () => {
    for (const table of [milanTables.GANA, milanTables.NADI]) {
      expect([0, 1, 2].map((value) => table.filter((entry) => entry === value).length)).toEqual([9, 9, 9]);
    }
  });
});

describe("Ashtakoota matching", () => {
  it("scores a worked example (groom Moon 10° Aries, bride Moon 20° Taurus)", () => {
    const result = ashtakoota({ moonLongitude: 10, manglik: false }, { moonLongitude: 50, manglik: false });
    expect(Object.fromEntries(result.kootas.map((koota) => [koota.id, koota.score]))).toEqual({
      varna: 1,
      vashya: 2,
      tara: 1.5,
      yoni: 3,
      maitri: 3,
      gana: 5,
      bhakoot: 0,
      nadi: 8,
    });
    expect(result.total).toBe(23.5);
    expect(result.verdict).toBe("average");
    expect(result.kootas.reduce((sum, koota) => sum + koota.max, 0)).toBe(36);
  });

  it("loses only Nadi when both Moons are identical", () => {
    const result = ashtakoota({ moonLongitude: 200, manglik: true }, { moonLongitude: 200, manglik: true });
    expect(result.total).toBe(28);
    expect(result.nadiException).toBe(false);
    expect(result.manglikBalanced).toBe(true);
  });
});

/** A minimal chart: each graha in a sign (degrees don't matter for the Manglik check). */
const chart = (signs: Partial<Record<GrahaId, number>>): PlanetPosition[] =>
  (["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const).map((id) => {
    const rashi = signs[id] ?? 0;
    return {
      id,
      longitude: rashi * 30 + 10,
      speed: 1,
      retrograde: false,
      combust: false,
      rashi,
      degree: 10,
      nakshatra: { index: 0, pada: 1, progress: 0 },
      house: 1,
      navamsa: 0,
      dignity: dignityOf(id, rashi),
    };
  });

describe("Manglik check", () => {
  it("finds Mars in the 7th from the lagna", () => {
    // Lagna Aries; Mars in Libra (7th), Moon and Venus placed so Mars is not Manglik from them.
    const result = manglikCheck(0, chart({ mars: 6, moon: 4, venus: 4, jupiter: 1 }));
    expect(result.houses.lagna).toBe(7);
    expect(result.from).toEqual(["lagna"]);
    expect(result.level).toBe("strong");
  });

  it("cancels it for Mars in its own sign or with Jupiter", () => {
    expect(manglikCheck(0, chart({ mars: 0, moon: 3, venus: 3, jupiter: 5 })).cancellations).toContain("ownOrExalted");
    expect(manglikCheck(3, chart({ mars: 6, moon: 1, venus: 1, jupiter: 6 })).cancellations).toContain(
      "jupiterWithMars",
    );
  });

  it("reports none when Mars is in a neutral house from all three", () => {
    expect(manglikCheck(0, chart({ mars: 2, moon: 0, venus: 0, jupiter: 0 })).level).toBe("none");
  });

  it("follows the classic rule by default: 1, 4, 7, 8, 12 from the lagna only", () => {
    // Mars in the 2nd from the lagna and the 8th from the Moon.
    const result = manglikCheck(0, chart({ mars: 1, moon: 6, venus: 0, jupiter: 4 }));
    expect(result.rule).toEqual({ houses: [1, 4, 7, 8, 12], from: ["lagna"] });
    expect(result.houses).toEqual({ lagna: 2, moon: 8, venus: 2 });
    expect(result.from).toEqual([]);
    expect(result.level).toBe("none");
  });

  it("counts the 2nd house, the Moon and Venus when the rule asks for them", () => {
    const wide = { houses: [1, 2, 4, 7, 8, 12], from: ["lagna", "moon", "venus"] } as const;
    expect(manglikCheck(0, chart({ mars: 1, moon: 1, venus: 1, jupiter: 4 }), wide).level).toBe("strong");
    // Mars in the 3rd from the lagna but the 7th from the Moon.
    const fromMoon = manglikCheck(0, chart({ mars: 2, moon: 8, venus: 0, jupiter: 1 }), wide);
    expect(fromMoon.from).toEqual(["moon"]);
    expect(fromMoon.level).toBe("mild");
  });
});
