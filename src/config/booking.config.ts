import type { BookingRules } from "../types/booking.ts";

const WORKING_DAY = [
  ["10:00", "13:00"],
  ["17:00", "20:00"],
] as const;

/**
 * When consultations can be booked (all times IST). The backend reads this
 * file too, so the times it accepts are the times the booking page offers;
 * that is why it imports types by relative path only.
 *
 * Siddhesh blocks extra time off by adding a busy event to his Google
 * Calendar: busy times are taken out of the open slots.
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
