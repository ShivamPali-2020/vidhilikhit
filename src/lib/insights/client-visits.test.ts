import { describe, expect, it } from "vitest";
import { furthestStep, minutesOf, pagesOf, sourceName, visitOrigin } from "./client-visits";
import { JOURNEY_STEPS } from "./journey";

const words = { direct: "Direct", other: "Other", unknown: "Not known" };

describe("a client's signed-in visits", () => {
  it("names sources the way Insights does", () => {
    expect(sourceName("google", words)).toBe("Google");
    expect(sourceName("x", words)).toBe("X");
    expect(sourceName("direct", words)).toBe("Direct");
    expect(sourceName("other", words)).toBe("Other");
    expect(sourceName("", words)).toBe("Not known");
  });

  it("says where a visit came from: the saved link's name first, nothing for direct", () => {
    expect(visitOrigin({ source: "instagram", linkName: "Instagram bio" }, words)).toBe("Instagram bio");
    expect(visitOrigin({ source: "instagram", linkName: null }, words)).toBe("Instagram");
    expect(visitOrigin({ source: "direct", linkName: null }, words)).toBeNull();
  });

  it("lists the pages opened in order, each once in a row", () => {
    expect(
      pagesOf([
        [0, "view", "/en/"],
        [10, "view", "/en/"],
        [20, "view", "/en/services/career/"],
        [30, "time", "2026-12-20T10:00"],
        [40, "view", "/en/book/career/"],
        [50, "view", "/en/"],
        [60, "whatsapp"],
      ]),
    ).toEqual(["/en/", "/en/services/career/", "/en/book/career/", "/en/"]);
    expect(pagesOf([])).toEqual([]);
  });

  it("shows the furthest step a visit reached", () => {
    expect(furthestStep(JOURNEY_STEPS.consultations | JOURNEY_STEPS.consultation | JOURNEY_STEPS.book | JOURNEY_STEPS.whatsapp)).toBe("book");
    expect(furthestStep(JOURNEY_STEPS.consultation | JOURNEY_STEPS.whatsapp)).toBe("whatsapp");
    expect(furthestStep(JOURNEY_STEPS.pay | JOURNEY_STEPS.failed)).toBe("pay");
    expect(furthestStep(JOURNEY_STEPS.paid | JOURNEY_STEPS.booked)).toBe("booked");
    expect(furthestStep(JOURNEY_STEPS.tool)).toBe("tool");
    expect(furthestStep(JOURNEY_STEPS.code_bad)).toBeNull();
    expect(furthestStep(0)).toBeNull();
  });

  it("rounds the minutes on the site", () => {
    expect(minutesOf({ startedAt: "2026-12-16T10:00:00Z", lastAt: "2026-12-16T10:12:40Z" })).toBe(13);
    expect(minutesOf({ startedAt: "2026-12-16T10:00:00Z", lastAt: "2026-12-16T10:00:20Z" })).toBe(0);
  });
});
