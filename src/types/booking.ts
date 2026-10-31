/**
 * Booking rules (`src/config/booking.config.ts`), shared by the website and
 * the backend. Self-contained (no imports), so the backend can read them.
 */

/** Opening hours for one weekday: `["10:00", "13:00"]` pairs, IST, 24-hour. */
export type OpenHours = readonly (readonly [open: string, close: string])[];

/** When and how consultations can be booked (docs/booking-payments/SKILL.md). */
export type BookingRules = {
  /** Every booking time is in this zone. */
  timeZone: "Asia/Kolkata";
  /** Its UTC offset in minutes. India has no daylight saving, so it never changes. */
  utcOffsetMinutes: number;
  /** Opening hours per weekday, Sunday first (index 0). An empty list = closed. */
  hours: readonly [OpenHours, OpenHours, OpenHours, OpenHours, OpenHours, OpenHours, OpenHours];
  /** Free time kept after every session. */
  gapMinutes: number;
  /** Sessions start on this grid (every 30 minutes from opening). */
  stepMinutes: number;
  /** The earliest bookable time is this far from now. */
  minNoticeMinutes: number;
  /** Bookable days: today and this many days after it. */
  maxDaysAhead: number;
  /** How long a time stays held while the client pays. */
  holdMinutes: number;
  /**
   * How long Razorpay keeps a payment authorised before returning it
   * (manual capture). Siddhesh must confirm within it.
   */
  captureWindowMinutes: number;
  /** A booking not confirmed this long before it starts is declined. */
  confirmBeforeMinutes: number;
  /** The refund policy's numbers (`src/content/<lang>/refund.json` says the same in words). */
  refunds: {
    /** Cancelled at least this long before the session: everything back. */
    fullBeforeHours: number;
    /** Cancelled later: this share back (0 = nothing; the policy offers one free reschedule instead). */
    latePercent: number;
  };
};
