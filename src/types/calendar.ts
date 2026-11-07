import type { PublicBooking } from "./api.ts";
import type { BookingPaidBy, BookingStatus } from "./database.ts";

/**
 * The dashboard's Calendar page and the Google Calendar sync
 * (docs/dashboard/SKILL.md → Calendar).
 */

/**
 * What an event in Google Calendar means for bookings:
 * - `busy`: blocks booking times (anything opaque Siddhesh put there);
 * - `available`: titled "Available…" (or "उपलब्ध…"): opens booking times;
 * - `own`: a busy event made from the dashboard's calendar (can be removed there);
 * - `session`: a confirmed session's event (made on confirm, with Meet);
 * - `request`: a waiting request's grey "Requested" event (doesn't block);
 * - `free`: shown as free, or declined: doesn't block.
 */
export type GoogleBlockKind = "busy" | "available" | "own" | "session" | "request" | "free";

/** One event or busy stretch from Google, as the Calendar page draws it. */
export type GoogleBlock = {
  id: string;
  /** The event's title; null for busy-only calendars, and for the team (they see "Busy"). */
  title: string | null;
  /** ISO instants. All-day events run midnight to midnight, India time. */
  start: string;
  end: string;
  allDay: boolean;
  kind: GoogleBlockKind;
  /** The booking a session or request event belongs to. */
  bookingId: string | null;
  /** Opens the event in Google Calendar (owners). */
  link: string | null;
  /** The booking calendar, or another calendar read for busy times (free/busy only). */
  source: "booking" | "other";
};

/** A session's event was changed in Google Calendar; Siddhesh decides what happens. */
export type CalendarFlag = { kind: "moved"; startsAt: string; endsAt: string } | { kind: "removed" };

/** Another Google calendar read for busy times, and whether the booking account can see it. */
export type ExtraCalendar = { id: string; access: "ok" | "no_access" | "unknown" };

/** `GET /admin/calendar/settings` (owners). */
export type CalendarSettings = {
  /** Invited to every confirmed session besides the client. */
  alsoInvite: string[];
  calendars: ExtraCalendar[];
  /** When the booking calendar's changes were last read, and what went wrong if it failed. */
  syncedAt: string | null;
  syncError: string | null;
};

/** `GET /admin/calendar?from=&to=`: Google's side of the dates shown. */
export type CalendarGoogleResponse = {
  ok: true;
  connected: boolean;
  /** Which account (owners only). */
  email: string | null;
  blocks: GoogleBlock[];
  /** Google couldn't be reached: the page shows bookings only, and says so. */
  unavailable: boolean;
  syncedAt: string | null;
};

export type CalendarSettingsResponse = { ok: true } & CalendarSettings;

/** `PUT /admin/calendar/settings`. */
export type CalendarSettingsRequest = { alsoInvite: string[]; calendars: string[] };

/** `POST /admin/calendar/events` (and `PATCH /admin/calendar/events/:id` to change one): a busy event, written to the booking Google Calendar. */
export type CalendarEventRequest = { title: string; startsAt: string; endsAt: string };
export type CalendarEventResponse = { ok: true; block: GoogleBlock };

/** `POST /admin/bookings/:id/calendar`: what to do about a session changed in Google Calendar. */
export type CalendarFlagAction = "accept" | "restore" | "dismiss";
export type CalendarFlagRequest = { action: CalendarFlagAction };
export type CalendarFlagResponse = { ok: true; booking: PublicBooking };

/** A booking as the Calendar page draws it (`dashboard_calendar()`). */
export type CalendarBooking = {
  id: string;
  reference: string;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  /** `endsAt` plus the gap after the session. */
  busyUntil: string;
  status: BookingStatus;
  confirmBy: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  locale: string;
  paidBy: BookingPaidBy;
  /** Made by the team in the dashboard (a payment link waiting, an "already paid" booking…). */
  madeByTeam: boolean;
  meetUrl: string | null;
  /** A combo's number of consultations. */
  consultations: number | null;
  flag: CalendarFlag | null;
  /** Owners only (null for the team). */
  amountPaise: number | null;
};

/** The Calendar page's views. */
export type CalendarView = "day" | "three" | "week" | "month" | "schedule";
