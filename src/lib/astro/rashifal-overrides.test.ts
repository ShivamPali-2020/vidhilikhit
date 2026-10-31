import { describe, expect, it } from "vitest";
import type { RashifalReading } from "../../types";
import { applyOverrides, overrideParagraphs, overridePeriod } from "./rashifal-overrides";

const reading = (rashi: number, period: RashifalReading["period"], key: string): RashifalReading => ({
  rashi,
  period,
  key,
  start: key,
  end: key,
  paragraphs: ["Generated words."],
  areas: { love: { score: 3, text: "" }, career: { score: 3, text: "" }, health: { score: 3, text: "" }, money: { score: 3, text: "" } },
  luckyColor: "gold",
  luckyNumber: 3,
});

describe("Siddhesh's own Rashifal", () => {
  it("replaces the paragraphs only for its rashi, period, key and language", () => {
    const readings = [reading(0, "tomorrow", "2026-11-02"), reading(1, "tomorrow", "2026-11-02")];
    const out = applyOverrides(
      readings,
      [
        { period: "daily", period_key: "2026-11-02", rashi: 0, lang: "hi", text: "पहला अनुच्छेद।\n\nदूसरा अनुच्छेद।" },
        { period: "daily", period_key: "2026-11-02", rashi: 1, lang: "en", text: "English words, not for Hindi readers." },
        { period: "weekly", period_key: "2026-11-02", rashi: 0, lang: "hi", text: "A weekly reading, not for this day." },
      ],
      "hi",
    );
    expect(out[0]?.paragraphs).toEqual(["पहला अनुच्छेद।", "दूसरा अनुच्छेद।"]);
    expect(out[0]?.luckyNumber).toBe(3);
    expect(out[1]).toBe(readings[1]);
  });

  it("keeps days, weeks and months apart", () => {
    expect([overridePeriod("today"), overridePeriod("tomorrow"), overridePeriod("weekly"), overridePeriod("monthly")]).toEqual(["daily", "daily", "weekly", "monthly"]);
    expect(overrideParagraphs("  One.\n \n\nTwo. \n")).toEqual(["One.", "Two."]);
  });
});
