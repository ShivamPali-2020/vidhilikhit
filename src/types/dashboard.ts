/**
 * Types for Siddhesh's dashboard (`/dashboard/`). Admins read bookings,
 * payments, refunds and history straight from Supabase (row-level security
 * lets them see every client's); actions go through the backend.
 */
import type { BirthDetails } from "./astro";
import type { BookingStatus, PaymentStatus } from "./database";

/** A booking as the dashboard shows it: the time, everything the client gave, and its payment. */
export type DashboardBooking = {
  id: string;
  reference: string;
  serviceSlug: string;
  startsAt: string;
  endsAt: string;
  /** `endsAt` plus the gap after the session: a confirmed session keeps others out until then. */
  busyUntil: string;
  status: BookingStatus;
  amountPaise: number;
  meetUrl: string | null;
  /** While awaiting approval: confirm before this, or it's declined by itself. */
  confirmBy: string | null;
  /** When the client booked. */
  createdAt: string;
  /** The client's language (their emails go out in it). */
  locale: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  birth: BirthDetails | null;
  partner: BirthDetails | null;
  address: string;
  question: string;
  payment: DashboardPayment | null;
};

/** A booking's Razorpay payment. */
export type DashboardPayment = {
  status: PaymentStatus;
  refundedPaise: number;
  razorpayPaymentId: string | null;
  method: string | null;
};

/** One change in a booking's history (`booking_events`). */
export type BookingHistoryEntry = {
  id: number;
  kind: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus | null;
  note: string | null;
  createdAt: string;
};

/** A refund of a booking's payment (or a held payment Razorpay released). */
export type DashboardRefund = {
  id: string;
  amountPaise: number;
  status: "pending" | "processed" | "failed";
  reason: string;
  createdAt: string;
};

/** How a request's time stands against the others. */
export type RequestStanding = {
  /** The confirmed session already in this time (gap included), if any. */
  takenBy: DashboardBooking | null;
  /** Other requests for an overlapping time. */
  others: DashboardBooking[];
};
