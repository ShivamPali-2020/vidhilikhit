/**
 * Types shared by the website and the backend (`supabase/functions/`).
 *
 * The backend imports this file directly, so it must stay self-contained:
 * types only, no `@/` paths; the only import is the (also self-contained)
 * database types, by relative path.
 */
import type { BookingStatus, PaymentStatus } from "./database.ts";

/** Response of `GET /api/health`. */
export type HealthResponse = {
  ok: true;
  service: "vidhilikhit-api";
  /** Where the backend is running, e.g. "supabase-edge" or "node". */
  runtime: string;
  /** Server time, ISO 8601. */
  time: string;
};

/** Error body returned by every backend route on failure. */
export type ApiErrorBody = {
  ok: false;
  error: {
    /** Stable machine-readable code, e.g. "not_found". */
    code: string;
    /** Human-readable explanation (English). */
    message: string;
  };
};

/**
 * Response of `POST /api/account/welcome` (called after signing in, with the
 * visitor's session). `sent` is false when the welcome already went out, or
 * their email isn't verified yet.
 */
export type WelcomeResponse = {
  ok: true;
  sent: boolean;
};

/** One day's open start times in `GET /api/bookings/availability`. */
export type AvailabilityDay = {
  /** IST date, "YYYY-MM-DD". */
  date: string;
  /** Start times, ISO 8601 (UTC). */
  slots: string[];
};

/** Response of `GET /api/bookings/availability?service=<slug>`: today and the next 30 days. */
export type AvailabilityResponse = {
  ok: true;
  service: string;
  days: AvailabilityDay[];
};

/** Birth details as JSON, the same shape as `profiles.birth_details`. */
export type BirthJson = {
  name: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", 24-hour. */
  time: string;
  place: { name: string; latitude: number; longitude: number; timeZone: string };
};

/**
 * What the booking form sends besides contact details, depending on the
 * consultation (`ServiceConfig.asks`): the client's birth details, a
 * partner's (Match Making), a property address (Vastu) and/or a question.
 */
export type BookingDetailsInput = {
  birth?: BirthJson;
  partner?: BirthJson;
  address?: string;
  question?: string;
};

/** Body of `POST /api/bookings/order`: holds the time and creates the Razorpay order. */
export type CreateOrderRequest = {
  service: string;
  /** One of the times from availability, ISO 8601. */
  startsAt: string;
  /** Language for the client's emails. */
  locale: "en" | "hi" | "mr";
  contact: {
    name: string;
    email: string;
    /** International form, "+919876543210". */
    phone: string;
  };
  details: BookingDetailsInput;
};

/** Response of `POST /api/bookings/order`: what Razorpay Checkout needs. */
export type CreateOrderResponse = {
  ok: true;
  bookingId: string;
  reference: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  /** Razorpay's public key id. */
  keyId: string;
  /** The order is open for paying until then. */
  holdExpiresAt: string;
};

/** Body of `POST /api/bookings/verify`: what Razorpay Checkout returns after paying. */
export type VerifyPaymentRequest = {
  bookingId: string;
  orderId: string;
  paymentId: string;
  signature: string;
};

/** A booking as its status page and the client see it (no other client's details). */
export type PublicBooking = {
  id: string;
  reference: string;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  amountPaise: number;
  /** Only once confirmed. */
  meetUrl: string | null;
  holdExpiresAt: string | null;
  confirmBy: string | null;
  payment: { status: PaymentStatus; refundedPaise: number } | null;
};

/** Response of the booking routes that return one booking. */
export type BookingResponse = {
  ok: true;
  booking: PublicBooking;
};

/** Body of `POST /api/bookings/:id/details`: what the client shared, and their WhatsApp number (international form). */
export type UpdateBookingDetailsRequest = {
  details: BookingDetailsInput;
  phone: string;
};

/** Response of `POST /api/bookings/:id/cancel`: the booking and what goes back to the client. */
export type CancelBookingResponse = {
  ok: true;
  booking: PublicBooking;
  /** `release`: a held payment goes back; `refund`: part or all of a charged one. */
  terms: { kind: "release" | "refund"; percent: number; amountPaise: number };
};

/** Response of the owner's confirm / reschedule / decline routes. */
export type OwnerActionResponse = {
  ok: true;
  booking: PublicBooking;
  /**
   * Confirm and reschedule: the Google Calendar event was made (`added`, with
   * its Meet link) or moved (`moved`), Google isn't connected, or it failed.
   * Adding a meeting link: made in the calendar (`added`) or pasted (`pasted`).
   */
  calendar?: "added" | "moved" | "not_connected" | "failed" | "pasted";
};

/**
 * Body of `POST /api/admin/bookings/:id/meet`: a Google Meet link to use;
 * without one, a Meet is made in the connected Google Calendar.
 */
export type AddMeetRequest = {
  url?: string;
};

/** Body of `POST /api/admin/bookings/:id/confirm`: optionally a different start (confirming at another time). */
export type ConfirmRequest = {
  startsAt?: string;
};

/** Body of `POST /api/admin/bookings/:id/reschedule`: the confirmed session's new start. */
export type RescheduleRequest = {
  startsAt: string;
};

/** Response of `GET /api/admin/bookings/:id/times`: times the booking can move to. */
export type OwnerTimesResponse = {
  ok: true;
  days: AvailabilityDay[];
};

/** Body of `POST /api/admin/bookings/:id/decline`. */
export type DeclineRequest = {
  /** Shown to the client in the email. */
  note?: string;
};

/** Body of `POST /api/admin/bookings/:id/notes/share`: how many files are shared with the note. */
export type ShareNotesRequest = {
  files: number;
};

/** Response of `POST /api/admin/bookings/:id/notes/share`: when the client was emailed. */
export type ShareNotesResponse = {
  ok: true;
  sharedAt: string;
};

/** Response of `GET /api/admin/google`. */
export type GoogleStatusResponse = {
  ok: true;
  connected: boolean;
  email: string | null;
  connectedAt: string | null;
};

/** Body of `POST /api/admin/google/connect`: where to come back to afterwards (the account page). */
export type GoogleConnectRequest = {
  returnTo: string;
};

/** Response of `POST /api/admin/google/connect`: Google's consent page. */
export type GoogleConnectResponse = {
  ok: true;
  url: string;
};

/** Response of `POST /api/admin/content/publish`: what went live, and whether the site's rebuild started. */
export type PublishResponse = {
  ok: true;
  publishedAt: string;
  /** Content store keys that changed (empty for a rebuild with nothing new). */
  keys: string[];
  /** `started`: Cloudflare is rebuilding; `not_configured`: no deploy hook yet; `failed`: Cloudflare refused. */
  build: "started" | "not_configured" | "failed";
};

/** Response of `GET /api/admin/content/publish`: whether publishing can rebuild the site. */
export type PublishStatusResponse = {
  ok: true;
  deployHook: boolean;
};

/** Response of `POST /api/cron/sweep`. */
export type SweepResponse = {
  ok: true;
  expired: number;
  declined: number;
  completed: number;
  /** Reminder emails sent before sessions. */
  reminded: number;
  /** Review requests sent after sessions. */
  reviewsAsked: number;
};
