import type { AvailabilityChoices, BookingRules, SessionEmailRules } from "../types/booking.ts";

const WORKING_DAY = [
  ["10:00", "13:00"],
  ["17:00", "20:00"],
] as const;

/**
 * When consultations can be booked (all times IST). The backend reads this
 * file too, so the times it accepts are the times the booking page offers;
 * that is why it imports types by relative path only.
 *
 * Siddhesh changes the hours, gap, start times, notice and booking window in
 * the dashboard (Availability), and adds time off there or as busy events in
 * his Google Calendar. Those saved settings replace the values below, which
 * apply until then; the rest of this file isn't editable there.
 */
export const bookingConfig = {
  timeZone: "Asia/Kolkata",
  utcOffsetMinutes: 330,
  // Sunday off; Monday to Saturday 10–1 and 5–8.
  hours: [[], WORKING_DAY, WORKING_DAY, WORKING_DAY, WORKING_DAY, WORKING_DAY, WORKING_DAY],
  gapMinutes: 10,
  stepMinutes: 30,
  minNoticeMinutes: 6 * 60,
  maxDaysAhead: 30,
  holdMinutes: 10,
  // 24 hours to confirm: Razorpay can't release a held payment early, so a
  // declined booking's money returns when this window ends.
  captureWindowMinutes: 24 * 60,
  confirmBeforeMinutes: 2 * 60,
  // The usual astrologer policy: everything back 24 hours or more before;
  // later, no refund (one free reschedule instead, done by Siddhesh).
  refunds: { fullBeforeHours: 24, latePercent: 0 },
} as const satisfies BookingRules;

/**
 * Emails the sweep sends around a session (docs/booking-payments/SKILL.md):
 * a reminder the day before, and a request for a review a few hours after,
 * in the daytime.
 */
export const sessionEmails = {
  reminderHoursBefore: 24,
  reminderMinMinutesAhead: 60,
  reviewHoursAfter: 3,
  reviewSendHours: [9, 20],
  reviewWithinDays: 7,
  reviewQuietDays: 60,
} as const satisfies SessionEmailRules;

/**
 * The choices the dashboard's Availability page offers (the database accepts
 * the same ranges: `public.availability`). A saved value outside them is
 * still shown.
 */
export const availabilityChoices = {
  gapMinutes: [0, 5, 10, 15, 20, 30],
  stepMinutes: [15, 20, 30, 60],
  minNoticeMinutes: [0, 60, 120, 240, 360, 720, 1440, 2880],
  maxDaysAhead: [7, 14, 30, 60, 90],
  // Opening and closing times offered for the hours, every 15 minutes in this range.
  earliest: "05:00",
  latest: "23:45",
  timeStepMinutes: 15,
  // Up to this many separate stretches of hours in one day.
  maxRangesPerDay: 6,
} as const satisfies AvailabilityChoices;

/**
 * How long a confirmed session may be made when Siddhesh changes its time or
 * length in the dashboard (the backend checks the same), and the grid the
 * calendar's drags snap to.
 */
export const sessionLength = {
  minMinutes: 5,
  maxMinutes: 12 * 60,
  dragStepMinutes: 15,
} as const;
