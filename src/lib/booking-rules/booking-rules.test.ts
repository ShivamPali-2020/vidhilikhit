import { describe, expect, it } from "vitest";
import { bookingConfig } from "@/config/booking.config";
import { meetLink } from "./meet";
import { cancellationTerms, confirmDeadline } from "./refunds";
import { addDays, bookingWindow, isOpenSlot, localDate, openSlots } from "./slots";

const HOUR = 3_600_000;
/** An IST wall-clock time as an instant: `ist("2026-11-02", "09:00")`. */
const ist = (date: string, time: string) => Date.parse(`${date}T${time}:00+05:30`);
const isoAt = (date: string, time: string) => new Date(ist(date, time)).toISOString();

// Monday 2 November 2026, 8 am IST.
const MONDAY_8AM = ist("2026-11-02", "08:00");
const slotsOn = (date: string, days: ReturnType<typeof openSlots>) =>
  days.find((day) => day.date === date)?.slots.map((slot) => new Date(Date.parse(slot) + 330 * 60_000).toISOString().slice(11, 16));

describe("openSlots", () => {
  const query = (busy: { start: number; end: number }[] = [], durationMinutes = 25) => ({
    rules: bookingConfig,
    durationMinutes,
    now: MONDAY_8AM,
    busy,
  });

  it("offers today and the next 30 days, with Sunday closed", () => {
    const days = openSlots(query());
    expect(days).toHaveLength(31);
    expect(days[0]?.date).toBe("2026-11-02");
    expect(days.at(-1)?.date).toBe("2026-12-02");
    expect(days.find((day) => day.date === "2026-11-08")?.slots).toEqual([]);
  });

  it("starts every 30 minutes and keeps sessions inside opening hours", () => {
    expect(slotsOn("2026-11-03", openSlots(query()))).toEqual([
      "10:00", "10:30", "11:00", "11:30", "12:00", "12:30",
      "17:00", "17:30", "18:00", "18:30", "19:00", "19:30",
    ]);
    // A 30-minute session still fits at 12:30 (ends 13:00); nothing starts after.
    expect(slotsOn("2026-11-03", openSlots(query([], 30)))?.slice(0, 6).at(-1)).toBe("12:30");
  });

  it("needs 6 hours' notice", () => {
    // At 8 am the earliest start is 2 pm, so today only the evening is open.
    expect(slotsOn("2026-11-02", openSlots(query()))?.[0]).toBe("17:00");
  });

  it("keeps a 10-minute gap after an existing booking and avoids busy calendar time", () => {
    const booked = { start: ist("2026-11-03", "10:00"), end: ist("2026-11-03", "10:35") }; // 25 min + 10 min gap
    const calendar = { start: ist("2026-11-03", "11:15"), end: ist("2026-11-03", "12:00") };
    const morning = slotsOn("2026-11-03", openSlots(query([booked, calendar])))?.filter((time) => time < "13:00");
    // 10:00 and 10:30 overlap the booking; 11:00 would run into the 11:15 event (with its gap).
    expect(morning).toEqual(["12:00", "12:30"]);
  });

  it("accepts only an offered time", () => {
    expect(isOpenSlot(query(), isoAt("2026-11-03", "10:30"))).toBe(true);
    expect(isOpenSlot(query(), isoAt("2026-11-03", "10:15"))).toBe(false);
    expect(isOpenSlot(query(), isoAt("2026-11-08", "10:00"))).toBe(false);
    expect(isOpenSlot(query(), isoAt("2026-11-02", "10:00"))).toBe(false);
  });

  it("opens extra stretches (\"Available\" in Google Calendar) on top of the weekly hours", () => {
    const sunday = { start: ist("2026-11-08", "10:00"), end: ist("2026-11-08", "11:00") };
    const lateTuesday = { start: ist("2026-11-03", "12:45"), end: ist("2026-11-03", "14:00") };
    const days = openSlots({ ...query(), open: [sunday, lateTuesday] });
    // Sunday is closed in the weekly hours; the hour opens 10:00 and 10:30 (both end by 11:00).
    expect(slotsOn("2026-11-08", days)).toEqual(["10:00", "10:30"]);
    // Tuesday keeps its hours and gains starts stepped from 12:45, without repeating 12:30.
    expect(slotsOn("2026-11-03", days)?.filter((time) => time < "17:00")).toEqual([
      "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "12:45", "13:15",
    ]);
    // Busy time still wins over an open stretch.
    const busy = { start: ist("2026-11-08", "10:20"), end: ist("2026-11-08", "10:40") };
    expect(slotsOn("2026-11-08", openSlots({ ...query([busy]), open: [sunday] }))).toEqual([]);
  });
});

describe("dates", () => {
  it("uses the IST date, not the UTC one", () => {
    // 1 am IST on 3 November is still 2 November in UTC.
    expect(localDate(ist("2026-11-03", "01:00"), bookingConfig)).toBe("2026-11-03");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("asks Google about the whole bookable range", () => {
    const { from, to } = bookingWindow(bookingConfig, MONDAY_8AM);
    expect(from).toBe(MONDAY_8AM);
    expect(to).toBe(ist("2026-12-03", "00:00"));
  });
});

describe("confirmDeadline", () => {
  it("is 2 hours before the session for a booking made shortly before", () => {
    const start = isoAt("2026-11-02", "17:00");
    expect(confirmDeadline(start, MONDAY_8AM, bookingConfig)).toBe(isoAt("2026-11-02", "15:00"));
  });

  it("is before Razorpay releases the payment for a booking far ahead", () => {
    const start = isoAt("2026-11-20", "10:00");
    // 24 hours after paying, less a 30-minute margin.
    expect(confirmDeadline(start, MONDAY_8AM, bookingConfig)).toBe(isoAt("2026-11-03", "07:30"));
  });
});

describe("cancellationTerms", () => {
  const start = ist("2026-11-10", "10:00");
  const terms = (status: Parameters<typeof cancellationTerms>[0]["status"], hoursBefore: number) =>
    cancellationTerms({ status, startsAt: new Date(start).toISOString(), amountPaise: 219_900, now: start - hoursBefore * HOUR, rules: bookingConfig });

  it("releases the whole held payment before Siddhesh confirms", () => {
    expect(terms("awaiting_approval", 3)).toEqual({ kind: "release", percent: 100, amountPaise: 219_900 });
  });

  it("refunds everything 24 hours or more before a confirmed session, nothing after that", () => {
    expect(terms("confirmed", 24)).toEqual({ kind: "refund", percent: 100, amountPaise: 219_900 });
    expect(terms("confirmed", 23)).toEqual({ kind: "refund", percent: 0, amountPaise: 0 });
  });

  it("can't cancel once the session has started, or a booking that is already closed", () => {
    expect(terms("confirmed", 0)).toBeNull();
    expect(terms("completed", 48)).toBeNull();
    expect(terms("declined", 48)).toBeNull();
  });
});

describe("meetLink", () => {
  it("takes a Meet link however it's pasted, in its plain form", () => {
    expect(meetLink("https://meet.google.com/abc-defg-hij")).toBe("https://meet.google.com/abc-defg-hij");
    expect(meetLink("  meet.google.com/ABC-DEFG-HIJ?authuser=0 ")).toBe("https://meet.google.com/abc-defg-hij");
    expect(meetLink("http://meet.google.com/abc-defg-hij/")).toBe("https://meet.google.com/abc-defg-hij");
  });

  it("refuses anything else", () => {
    for (const input of ["", "abc-defg-hij", "https://zoom.us/j/123", "https://meet.google.com.evil.example/abc-defg-hij", "https://meet.google.com/abc-defg-hi", "javascript:alert(1)"]) {
      expect(meetLink(input)).toBeNull();
    }
  });
});
