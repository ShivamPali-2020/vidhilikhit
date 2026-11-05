import type { ClientSummary, DashboardBooking } from "@/types";
import { sessionHeld } from "../clients/loyalty";

/**
 * The Clients pages' sums, worked out from the bookings and payments the
 * dashboard already reads (owners see every row; team members
 * see no money, so their sums are null).
 */

/** What a booking paid to Siddhesh directly brought in (a cancelled one counts nothing: he settles it himself). */
const paidOutside = (booking: DashboardBooking): number =>
  booking.paidBy === "outside" && (booking.status === "confirmed" || booking.status === "completed" || booking.status === "no_show") ? (booking.amountPaise ?? 0) : 0;

/** What a payment brought in: charged minus refunded (a held or failed one, nothing). */
export const netPaise = (payment: { status: string; amountPaise?: number; refundedPaise: number } | null, amountPaise = payment?.amountPaise ?? 0): number =>
  payment && (payment.status === "captured" || payment.status === "refunded") ? Math.max(0, amountPaise - payment.refundedPaise) : 0;

/** Everyone who booked, by email (lowercase), most recently active first. */
export const clientsFrom = (bookings: readonly DashboardBooking[], now: number): ClientSummary[] => {
  const byEmail = new Map<string, DashboardBooking[]>();
  for (const booking of bookings) {
    if (booking.status === "held" || booking.status === "expired") continue;
    const email = booking.contactEmail.toLowerCase();
    byEmail.set(email, [...(byEmail.get(email) ?? []), booking]);
  }
  const clients = [...byEmail.entries()].map(([email, list]): ClientSummary => {
    const newest = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latest = newest[0]!;
    const held = list.filter((booking) => sessionHeld(booking, now));
    const upcoming = list
      .filter((booking) => booking.status === "confirmed" && Date.parse(booking.startsAt) > now)
      .map((booking) => booking.startsAt)
      .sort()[0];
    return {
      email,
      name: latest.contactName,
      phone: latest.contactPhone,
      locale: latest.locale,
      bookings: list.length,
      sessions: held.length,
      upcoming: upcoming ?? null,
      lastSession: held.map((booking) => booking.startsAt).sort().at(-1) ?? null,
      firstBooked: newest.at(-1)!.createdAt,
      paidPaise: list.some((booking) => booking.amountPaise === null)
        ? null
        : list.reduce((sum, booking) => sum + netPaise(booking.payment, booking.amountPaise ?? 0) + paidOutside(booking), 0),
      services: [...new Set(newest.map((booking) => booking.serviceSlug))],
    };
  });
  const activity = (client: ClientSummary) => client.upcoming ?? client.lastSession ?? client.firstBooked;
  return clients.sort((a, b) => activity(b).localeCompare(activity(a)));
};
