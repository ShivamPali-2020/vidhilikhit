import { describe, expect, it } from "vitest";
import { JOURNEY_STEPS as S } from "./journey";
import { closeness, isLive, spanRange } from "./live";

describe("the Live page's rules", () => {
  it("says who's on the website now: seen in the last 2 minutes", () => {
    const now = Date.parse("2026-12-17T10:10:00Z");
    expect(isLive("2026-12-17T10:08:30Z", now)).toBe(true);
    expect(isLive("2026-12-17T10:07:59Z", now)).toBe(false);
    expect(isLive(null, now)).toBe(false);
  });

  it("marks how close someone is to booking", () => {
    expect(closeness(S.book | S.booked)).toBe("booked");
    expect(closeness(S.paid)).toBe("booked");
    expect(closeness(S.consultation | S.time)).toBe("booking");
    expect(closeness(S.plan)).toBe("booking");
    expect(closeness(S.whatsapp)).toBe("chat");
    expect(closeness(S.consultations | S.tool | S.tool_used)).toBeNull();
  });

  it("covers today, 7 or 30 days from midnight in India", () => {
    // 1:00 am in India on 18 December.
    const now = Date.parse("2026-12-17T19:30:00Z");
    expect(spanRange("today", now)).toEqual({ from: "2026-12-17T18:30:00.000Z", to: "2026-12-17T19:31:00.000Z" });
    expect(spanRange("7d", now).from).toBe("2026-12-11T18:30:00.000Z");
    expect(spanRange("30d", now).from).toBe("2026-11-18T18:30:00.000Z");
  });
});
