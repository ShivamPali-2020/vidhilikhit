import { describe, expect, it } from "vitest";
import { i18nConfig } from "@/config/i18n.config";
import { composeReading, rashifalSky } from "@/lib/astro/rashifal";
import { rashifalWords } from "@/lib/astro/rashifal-words";
import { getAstroNames, getRashifalTemplates } from "@/lib/content/get-astro-content";
import type { RashifalPeriod, RashifalTemplates } from "@/types";
import { getAt, locateText, markText, MARK, placeholdersOf, setAt, textsOf, WORD_GROUPS, wordKey, wordProblem, wordProblems } from "./rashifal-words";

const options = { timeZone: "Asia/Kolkata", nodeType: "mean" } as const;

describe("Rashifal words editor", () => {
  it("covers every text of the library exactly once", async () => {
    const seed = await getRashifalTemplates("en");
    const covered = WORD_GROUPS.flatMap((group) => group.fields.flatMap((field) => textsOf(seed, field)));
    const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : Object.values(value as object).flatMap(strings));
    expect(covered).toEqual(strings(seed));
    expect(new Set(WORD_GROUPS.flatMap((group) => group.fields.map((field) => wordKey(field.path)))).size).toBe(WORD_GROUPS.flatMap((group) => group.fields).length);
  });

  it.each(i18nConfig.locales)("finds no problems in the %s seed, with the same placeholders as English", async (locale) => {
    const [seed, english] = await Promise.all([getRashifalTemplates(locale), getRashifalTemplates("en")]);
    expect(wordProblems(seed, english)).toEqual(new Map());
  });

  it("reads and writes by path without touching the original", () => {
    const value = { a: { list: ["x", "y"] }, b: 1 };
    const next = setAt(value, ["a", "list", 1], "z");
    expect(next).toEqual({ a: { list: ["x", "z"] }, b: 1 });
    expect(value.a.list[1]).toBe("y");
    expect(getAt(next, ["a", "list", 1])).toBe("z");
    expect(getAt(next, ["missing", 0])).toBeUndefined();
  });

  it("checks placeholders, emptiness and length", () => {
    expect(placeholdersOf("{a} and {b}, {a}")).toEqual(["a", "b"]);
    expect(wordProblem("The Moon is in {nakshatra}. {note}", ["nakshatra", "note"])).toBeNull();
    expect(wordProblem("The Moon is in {nakshatra}.", ["nakshatra", "note"])).toEqual({ kind: "missing", names: ["note"] });
    expect(wordProblem("In {nakshtra}. {note} {nakshatra}", ["nakshatra", "note"])).toEqual({ kind: "unknown", names: ["nakshtra"] });
    expect(wordProblem("   ", [])).toEqual({ kind: "empty" });
    expect(wordProblem("x".repeat(601), [])).toEqual({ kind: "long" });
  });

  it("finds where a text shows in the readings, and says when it doesn't", async () => {
    const [names, seed] = await Promise.all([getAstroNames("en"), getRashifalTemplates("en")]);
    const skies = new Map<RashifalPeriod, ReturnType<typeof rashifalSky>>();
    const compose = (period: RashifalPeriod, rashi: number, templates: RashifalTemplates) => {
      if (!skies.has(period)) skies.set(period, rashifalSky(period, "2026-11-01", options.timeZone, options.nodeType));
      return composeReading(skies.get(period)!, rashi, rashifalWords("en", names, templates));
    };

    // Jupiter's house is the same for one rashi each month: always found, in the monthly reading.
    const jupiter = locateText(markText(seed, ["monthly", "jupiter", 4]), compose, ["monthly"]);
    expect(jupiter?.period).toBe("monthly");
    expect(jupiter?.paragraph).not.toBeNull();
    expect(jupiter?.reading.paragraphs.join(" ")).not.toContain(MARK);
    expect(jupiter?.reading.paragraphs[jupiter.paragraph!]).toBe(seed.monthly.jupiter[4]);

    // A life area's line is found in its area, not a paragraph.
    const spots = (["high", "mid", "low"] as const).flatMap((band) => [0, 1].map((variant) => locateText(markText(seed, ["areas", "love", band], variant), compose, ["today"])));
    const found = spots.find((spot) => spot !== null);
    expect(found?.area).toBe("love");
    expect(found?.paragraph).toBeNull();

    // Only one nakshatra is in the sky on a day: most notes don't show.
    const misses = seed.daily.nakshatraNotes.filter((_, index) => locateText(markText(seed, ["daily", "nakshatraNotes", index]), compose, ["today"]) === null);
    expect(misses.length).toBeGreaterThan(20);
  });
});
