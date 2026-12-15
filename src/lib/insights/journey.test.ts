import { describe, expect, it } from "vitest";
import { checkBeacon, cleanCampaign, findRef, JOURNEY_STEPS, pageSteps, refOf, stepsIn } from "./journey";

const VISITOR = "7a3c9e10-1b2c-4d5e-8f90-123456789abc";
const VISIT = "0f1e2d3c-4b5a-4968-8776-5a4b3c2d1e0f";

describe("the journey's rules", () => {
  it("knows which pages are which steps", () => {
    expect(pageSteps("/en/services/")).toBe(JOURNEY_STEPS.consultations);
    expect(pageSteps("/hi/services/career-consultation/")).toBe(JOURNEY_STEPS.consultation);
    expect(pageSteps("/en/book/career-consultation/")).toBe(JOURNEY_STEPS.book);
    expect(pageSteps("/en/book/status/")).toBe(0);
    expect(pageSteps("/mr/kundli/")).toBe(JOURNEY_STEPS.tool);
    expect(pageSteps("/en/horoscope/daily/mesh/")).toBe(JOURNEY_STEPS.tool);
    expect(pageSteps("/en/about/")).toBe(0);
    expect(stepsIn(JOURNEY_STEPS.book | JOURNEY_STEPS.paid)).toEqual(["book", "paid"]);
  });

  it("gives each visitor a short WhatsApp ref and finds it again in a pasted message", () => {
    expect(refOf(VISITOR)).toBe("VL-F8Y9");
    expect(refOf("00000000-0000-4000-8000-000000000000")).toBe("VL-0000");
    expect(refOf("fffff000-0000-4000-8000-000000000000")).toBe("VL-ZZZZ");
    expect(findRef("Hello, I'd like to book Career Consultation.\n\nRef VL-F8Y9")).toBe("VL-F8Y9");
    expect(findRef("ref vl-f8y9 thanks")).toBe("VL-F8Y9");
    expect(findRef("Ref VL 7K2Q")).toBe("VL-7K2Q");
    // Read as typed by hand: O is 0, I and L are 1.
    expect(findRef("VL-OIL2")).toBe("VL-0112");
    expect(findRef("VL-7K2U")).toBeNull(); // no U in the alphabet
    expect(findRef("XVL-7K2Q2")).toBeNull();
    expect(findRef("no ref here")).toBeNull();
  });

  it("keeps campaign names as plain words", () => {
    expect(cleanCampaign("Diwali Sale 2026!")).toBe("diwali-sale-2026");
    expect(cleanCampaign("  ")).toBeNull();
  });

  it("checks a beacon: IDs, our own pages, known steps, times inside the visit", () => {
    const beacon = checkBeacon({
      v: VISITOR,
      s: VISIT,
      n: 1,
      a: 120_000,
      src: "Instagram",
      cmp: "Diwali",
      land: "/en/",
      e: [
        [0, "view", "/en/"],
        [30_000, "view", "/en/services/career-consultation/?utm_source=x"],
        [60_000, "view", "/en/book/career-consultation/"],
        [70_000, "time", "career-consultation"],
        [80_000, "code", "DIWALI<script>"],
        [90_000, "bogus", "x"],
        [100_000, "view", "https://evil.example/"],
        [999_999, "paid", "career-consultation"],
        "nonsense",
      ],
    });
    expect(beacon).toMatchObject({
      visitor: VISITOR,
      visit: VISIT,
      isNew: true,
      source: "instagram",
      campaign: "diwali",
      landing: "/en/",
      views: 3,
      steps: JOURNEY_STEPS.consultation | JOURNEY_STEPS.book | JOURNEY_STEPS.time | JOURNEY_STEPS.code,
    });
    expect(beacon?.events).toEqual([
      [0, "view", "/en/"],
      [30, "view", "/en/services/career-consultation/"],
      [60, "view", "/en/book/career-consultation/"],
      [70, "time", "career-consultation"],
      [80, "code", "DIWALIscript"],
    ]);

    expect(checkBeacon({ v: VISITOR, s: VISIT, a: 10, src: "", land: "/en/", e: [] })?.source).toBe("direct");
    expect(checkBeacon({ v: VISITOR, s: VISITOR, a: 10, land: "/en/", e: [] })).toBeNull();
    expect(checkBeacon({ v: "nope", s: VISIT, a: 10, land: "/en/", e: [] })).toBeNull();
    expect(checkBeacon({ v: VISITOR, s: VISIT, a: 2 * 24 * 60 * 60_000, land: "/en/", e: [] })).toBeNull();
    expect(checkBeacon({ v: VISITOR, s: VISIT, a: 10, land: "/dashboard/", e: [] })).toBeNull();
    expect(checkBeacon(null)).toBeNull();
  });
});
