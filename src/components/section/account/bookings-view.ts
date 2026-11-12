import { fillTemplate, formatInr } from "@/lib/format";
import type { AccountBooking, AccountContent, Locale } from "@/types";

export type BookingFilter = "upcoming" | "completed" | "past" | "all";

/** Whether a booking is upcoming and active (or awaiting confirmation/payment). */
export const isUpcomingBooking = (booking: AccountBooking, now: number): boolean =>
  Date.parse(booking.endsAt) >= now && (booking.status === "held" || booking.status === "awaiting_approval" || booking.status === "confirmed");

/** Which category bucket a booking belongs to (`upcoming`, `completed`, or `past`). */
export const bookingBucket = (booking: AccountBooking, now: number): Exclude<BookingFilter, "all"> => {
  if (isUpcomingBooking(booking, now)) return "upcoming";
  if (booking.status === "completed" || booking.status === "confirmed" || Boolean(booking.notes)) return "completed";
  return "past";
};

/** Soonest upcoming active session (or null when none). */
export const nextUpcomingBooking = (bookings: readonly AccountBooking[], now: number): AccountBooking | null =>
  [...bookings].filter((booking) => isUpcomingBooking(booking, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;

/** Payment or plan-credit fragment on a booking's summary line. */
export const bookingChargeText = (booking: AccountBooking, content: AccountContent["account"]["bookings"], locale: Locale): string => {
  if (booking.paidBy === "subscription") return booking.planLabel || content.payment.subscription;
  if (booking.paidBy === "free") {
    return booking.offer ? fillTemplate(content.payment.freeOffer, { offer: booking.offer.label }) : content.payment.free;
  }
  return formatInr(booking.amountPaise / 100, locale);
};

