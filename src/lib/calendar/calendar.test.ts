import { describe, expect, it } from "vitest";
import type { CalendarBooking } from "@/types";
import { clashFor, clipToDay, clockOf, dayItems, daySummary, istDateOf, layoutLanes, minuteOfDay, rangeFromFields, rangeOf, snapMinutes, stepAnchor, viewDates, weekStart } from "./calendar";

/** An IST wall-clock time as an ISO instant. */
const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();

let count = 0;
const booking = (time: string, status: CalendarBooking["status"], extra: Partial<CalendarBooking> = {}): CalendarBooking => {
  count += 1;
  const startsAt = at("2026-11-03", time);
  return {
    id: `b${count}`,
    reference: `VL-${count}`,
    serviceSlug: "career-consultation",
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 25 * 60_000).toISOString(),
    busyUntil: new Date(Date.parse(startsAt) + 35 * 60_000).toISOString(),
    status,
    confirmBy: null,
    holdExpiresAt: null,
    createdAt: startsAt,
    name: `Client ${count}`,
    email: `c${count}@example.com`,
    phone: "",
    locale: "en",
    paidBy: "online",
    madeByTeam: false,
    meetUrl: null,
    consultations: null,
    flag: null,
    amountPaise: null,
    ...extra,
  };
};

describe("dates", () => {
  it("uses India's day, Monday-first weeks, and six-week months", () => {
    expect(istDateOf("2026-11-02T20:00:00Z")).toBe("2026-11-03"); // 1:30 am IST
    expect(minuteOfDay(at("2026-11-03", "10:30"), "2026-11-03")).toBe(630);
    expect(weekStart("2026-11-08")).toBe("2026-11-02"); // Sunday → its Monday
    expect(viewDates("three", "2026-11-03")).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(viewDates("week", "2026-11-05")[0]).toBe("2026-11-02");
    const month = viewDates("month", "2026-11-18");
    expect(month).toHaveLength(42);
    expect(month[0]).toBe("2026-10-26"); // the Monday before 1 November
    expect(rangeOf(["2026-11-03", "2026-11-04"])).toEqual({ from: "2026-11-02T18:30:00.000Z", to: "2026-11-04T18:30:00.000Z" });
  });

  it("steps by the view's length; months by the month", () => {
    expect(stepAnchor("three", "2026-11-03", 1)).toBe("2026-11-06");
    expect(stepAnchor("week", "2026-11-03", -1)).toBe("2026-10-27");
    expect(stepAnchor("month", "2026-01-31", 1)).toBe("2026-02-01");
    expect(stepAnchor("month", "2026-01-15", -1)).toBe("2025-12-01");
  });
});

describe("a day's column", () => {
  it("stacks requests for the same time, soonest deadline first; a lone request stays a card", () => {
    const late = booking("10:00", "awaiting_approval", { confirmBy: at("2026-11-03", "08:00") });
    const early = booking("10:00", "awaiting_approval", { confirmBy: at("2026-11-02", "20:00") });
    const overlapping = booking("10:20", "awaiting_approval");
    const alone = booking("17:00", "awaiting_approval");
    const items = dayItems([late, early, overlapping, alone], "2026-11-03", false);
    expect(items.map((item) => item.kind)).toEqual(["stack", "booking"]);
    const [stack] = items;
    expect(stack?.kind === "stack" && stack.requests.map((request) => request.id)).toEqual([early.id, late.id, overlapping.id]);
    expect(stack?.kind === "stack" && stack.takenBy).toBeNull();
  });

  it("says which confirmed session took the requests' time, its gap included", () => {
    const session = booking("09:30", "confirmed"); // busy until 10:05
    const request = booking("10:00", "awaiting_approval");
    const [first, second] = dayItems([session, request], "2026-11-03", false);
    expect(first).toMatchObject({ kind: "booking", id: session.id });
    expect(second?.kind === "stack" && second.takenBy?.id).toBe(session.id);
  });

  it("leaves closed bookings out unless asked for", () => {
    const declined = booking("12:00", "declined");
    const confirmed = booking("12:00", "confirmed");
    expect(dayItems([declined, confirmed], "2026-11-03", false).map((item) => item.id)).toEqual([confirmed.id]);
    expect(dayItems([declined, confirmed], "2026-11-03", true)).toHaveLength(2);
  });

  it("counts a day's sessions and requests for the month view", () => {
    expect(daySummary([booking("10:00", "confirmed"), booking("11:00", "completed"), booking("12:00", "awaiting_approval"), booking("13:00", "cancelled")], "2026-11-03")).toEqual({
      sessions: 2,
      requests: 1,
    });
  });
});

describe("lanes", () => {
  it("puts overlapping items side by side and lets the rest use the whole width", () => {
    const placed = layoutLanes([
      { id: "a", start: 0, end: 60 },
      { id: "b", start: 30, end: 90 },
      { id: "c", start: 60, end: 120 }, // a has ended: lane 0 again
      { id: "d", start: 200, end: 230 },
    ]);
    expect(placed.map(({ id, lane, lanes }) => [id, lane, lanes])).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
      ["c", 0, 2],
      ["d", 0, 1],
    ]);
  });
});

describe("the grid", () => {
  it("snaps to the step and clips stretches to the day", () => {
    expect(snapMinutes(607, 15)).toBe(600);
    expect(snapMinutes(608, 15)).toBe(615);
    expect(clipToDay(Date.parse(at("2026-11-02", "23:00")), Date.parse(at("2026-11-03", "01:00")), "2026-11-03")).toEqual({ from: 0, to: 60 });
    expect(clipToDay(Date.parse(at("2026-11-04", "01:00")), Date.parse(at("2026-11-04", "02:00")), "2026-11-03")).toBeNull();
  });
});

describe("changing a time", () => {
  it("reads the date, start and end fields in IST, an earlier end being the next day", () => {
    expect(rangeFromFields("2026-11-03", "12:45", "13:30")).toEqual({ start: Date.parse(at("2026-11-03", "12:45")), end: Date.parse(at("2026-11-03", "13:30")) });
    expect(rangeFromFields("2026-11-03", "23:30", "00:15")).toEqual({ start: Date.parse(at("2026-11-03", "23:30")), end: Date.parse(at("2026-11-04", "00:15")) });
    expect(rangeFromFields("2026-11-03", "12:00", "12:00")?.end).toBe(Date.parse(at("2026-11-04", "12:00")));
    expect(rangeFromFields("2026-11-03", "", "13:00")).toBeNull();
    expect(rangeFromFields("", "12:00", "13:00")).toBeNull();
    expect(clockOf(at("2026-11-03", "09:05"))).toBe("09:05");
  });

  it("finds the confirmed session a new time would clash with, gaps included, never the booking itself", () => {
    const moving = booking("10:00", "confirmed");
    const other = booking("12:00", "confirmed");
    const request = booking("11:00", "awaiting_approval");
    const all = [moving, other, request];
    const range = (from: string, to: string) => [Date.parse(at("2026-11-03", from)), Date.parse(at("2026-11-03", to))] as const;
    expect(clashFor(all, moving, ...range("10:15", "10:40"))).toBeNull(); // over its own old time
    expect(clashFor(all, moving, ...range("11:00", "11:25"))).toBeNull(); // requests don't hold a time
    expect(clashFor(all, moving, ...range("11:30", "11:55"))).toBe(other); // its 10-minute gap reaches 12:05
    expect(clashFor(all, moving, ...range("12:30", "12:45"))).toBe(other); // inside the other's gap
    expect(clashFor(all, moving, ...range("12:35", "13:00"))).toBeNull();
  });
});
