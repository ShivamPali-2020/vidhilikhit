import { describe, expect, it } from "vitest";
import { checkBeacon, cleanCampaign, findRef, JOURNEY_STEPS, pageSteps, rashiOfPath, REF_PATTERN, refOf, stepsIn, toolOfPath } from "./journey";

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

  it("knows each free tool's pages, and a Rashifal sign's page by period and sign", () => {
    expect(toolOfPath("/en/kundli/")).toBe("kundli");
    expect(toolOfPath("/hi/kundli-matching/")).toBe("milan");
    expect(toolOfPath("/mr/manglik-dosha/")).toBe("manglik");
    expect(toolOfPath("/en/panchang/")).toBe("panchang");
    expect(toolOfPath("/en/horoscope/weekly/mesh/")).toBe("rashifal");
    expect(toolOfPath("/en/services/")).toBeNull();
    expect(rashiOfPath("/hi/horoscope/weekly/mesh/")).toBe("weekly|mesh");
    expect(rashiOfPath("/en/horoscope/today/meen/")).toBe("today|meen");
    expect(rashiOfPath("/en/horoscope/")).toBeNull();
    expect(rashiOfPath("/en/horoscope/yearly/mesh/")).toBeNull();
  });

  it("takes a leave beacon only when it brings nothing else", () => {
    const base = { v: VISITOR, s: VISIT, a: 60_000, src: "direct", land: "/en/" };
    expect(checkBeacon({ ...base, e: [], l: 1 })?.leaving).toBe(true);
    expect(checkBeacon({ ...base, e: [[1000, "view", "/en/services/"]], l: 1 })?.leaving).toBe(false);
    expect(checkBeacon({ ...base, e: [] })?.leaving).toBe(false);
    // A ping (Live now): only with no events, and never a leave.
    expect(checkBeacon({ ...base, e: [], p: 1 })).toMatchObject({ pinging: true, leaving: false });
    expect(checkBeacon({ ...base, e: [[1000, "view", "/en/services/"]], p: 1 })?.pinging).toBe(false);
    expect(checkBeacon({ ...base, e: [], p: 1, l: 1 })).toMatchObject({ pinging: false, leaving: true });
  });

  it("gives each visitor a short WhatsApp ref and finds it again in a pasted message", () => {
    // Six characters; the first four are the code made before 2026-12-18.
    expect(refOf(VISITOR)).toBe("VL-F8Y9W4");
    expect(refOf("00000000-0000-4000-8000-000000000000")).toBe("VL-000000");
    expect(refOf("ffffffff-0000-4000-8000-000000000000")).toBe("VL-ZZZZZZ");
    expect(refOf("fffff000-0000-4000-8000-000000000000")).toBe("VL-ZZZZ00");
    expect(REF_PATTERN.test(refOf(VISITOR))).toBe(true);
    expect(REF_PATTERN.test("VL-F8Y9")).toBe(true);
    expect(REF_PATTERN.test("VL-F8Y9W")).toBe(false);
    expect(findRef("Website code: VL-F8Y9W4")).toBe("VL-F8Y9W4");
    expect(findRef("website code vl f8y9w4.")).toBe("VL-F8Y9W4");
    expect(findRef("VL-F8Y9W")).toBeNull();
    expect(findRef("Hello, I'd like to book Career Consultation.\n\nRef VL-F8Y9")).toBe("VL-F8Y9");
    expect(findRef("Namaste Siddhesh, I would like to book the Career consultation.\n\nWebsite code: VL-F8Y9")).toBe("VL-F8Y9");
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

  it("keeps a free tool's nudge (asked) only when it names a tool", () => {
    const beacon = checkBeacon({
      v: VISITOR,
      s: VISIT,
      a: 60_000,
      land: "/en/kundli/",
      e: [
        [0, "view", "/en/kundli/"],
        [20_000, "asked", "kundli"],
        [30_000, "asked", "tarot"],
        [40_000, "asked"],
      ],
    });
    expect(beacon?.events).toEqual([
      [0, "view", "/en/kundli/"],
      [20, "asked", "kundli"],
    ]);
    expect(beacon?.steps).toBe(JOURNEY_STEPS.tool | JOURNEY_STEPS.asked);
  });

  it("keeps the nudge card's steps only when they name a tool", () => {
    const beacon = checkBeacon({
      v: VISITOR,
      s: VISIT,
      a: 60_000,
      land: "/en/kundli/",
      e: [
        [0, "view", "/en/kundli/"],
        [20_000, "nudged", "kundli"],
        [25_000, "nudge_ask", "kundli"],
        [26_000, "nudge_book", "tarot"],
        [27_000, "nudge_book"],
      ],
    });
    expect(beacon?.events.map((event) => event[1])).toEqual(["view", "nudged", "nudge_ask"]);
    expect(beacon?.steps).toBe(JOURNEY_STEPS.tool | JOURNEY_STEPS.nudged | JOURNEY_STEPS.nudge_ask);
  });

  it("keeps the link's medium, content and saved link, cleaned, and takes a beacon without them", () => {
    const tagged = checkBeacon({ v: VISITOR, s: VISIT, a: 10, src: "yt", med: "Paid Ads", cnt: "Reel 14 Dec", lnk: "K7M2QD", land: "/en/", e: [] });
    expect(tagged).toMatchObject({ source: "youtube", medium: "paid-ads", content: "reel-14-dec", link: "k7m2qd" });
    const old = checkBeacon({ v: VISITOR, s: VISIT, a: 10, src: "google", cmp: "diwali", land: "/en/", e: [] });
    expect(old).toMatchObject({ source: "google", campaign: "diwali", medium: null, content: null, link: null });
    expect(checkBeacon({ v: VISITOR, s: VISIT, a: 10, src: "x", med: 5, cnt: "  ", lnk: "z".repeat(60), land: "/en/", e: [] })).toMatchObject({ medium: null, content: null, link: "z".repeat(40) });
  });
});
