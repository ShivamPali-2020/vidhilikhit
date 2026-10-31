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

/** When the sweep emails clients around a session (`sessionEmails` in `booking.config.ts`). */
export type SessionEmailRules = {
  /** A confirmed session's reminder goes this long before it (not when it was confirmed or moved within that time). */
  reminderHoursBefore: number;
  /** …and not in its last this-many minutes (the Meet invitation's own alerts cover that). */
  reminderMinMinutesAhead: number;
  /** The review request goes this long after a session ends… */
  reviewHoursAfter: number;
  /** …only between these hours, India time ([from, to), 24-hour clock)… */
  reviewSendHours: readonly [number, number];
  /** …for sessions that ended within this many days… */
  reviewWithinDays: number;
  /** …and to a client at most once in this many days (never once they've reviewed). */
  reviewQuietDays: number;
};

/**
 * The part of the rules Siddhesh edits in the dashboard (`public.availability`);
 * the backend lays it over `booking.config.ts`. Payment, confirmation and
 * refund rules stay in the file, as the refund policy's words depend on them.
 */
export type AvailabilitySettings = Pick<BookingRules, "hours" | "gapMinutes" | "stepMinutes" | "minNoticeMinutes" | "maxDaysAhead">;

/** Days or hours Siddhesh is away (`public.time_off`): nobody can book into them. */
export type TimeOffEntry = {
  id: string;
  /** ISO 8601. Whole days run from midnight IST to midnight IST after the last day. */
  startsAt: string;
  endsAt: string;
  /** Whole days (shown as dates) or part of a day (shown with times). */
  allDay: boolean;
  /** Private note ("Diwali"). */
  note: string;
};

/** What the dashboard offers for each setting (`availabilityChoices` in `booking.config.ts`). */
export type AvailabilityChoices = {
  gapMinutes: readonly number[];
  stepMinutes: readonly number[];
  minNoticeMinutes: readonly number[];
  maxDaysAhead: readonly number[];
  /** "HH:MM": the first and last opening or closing time offered. */
  earliest: string;
  latest: string;
  timeStepMinutes: number;
  maxRangesPerDay: number;
};
