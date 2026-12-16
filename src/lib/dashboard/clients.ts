import type { ClientRecord, ClientSummary, DashboardBooking } from "@/types";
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

/**
 * A client with no bookings yet, from their profile (`record`) or, failing
 * that, their earliest plan: no sessions, nothing paid (null for team
 * members, who see no money), "since" when they were added (or made their
 * account) or given the plan. Null when there's neither.
 */
export const summaryWithoutBookings = (
  email: string,
  record: ClientRecord | null,
  plan: { contactName: string; locale: string; createdAt: string } | null,
  seesMoney: boolean,
): ClientSummary | null => {
  const source = record ?? (plan ? { name: plan.contactName, phone: "", locale: plan.locale, createdAt: plan.createdAt } : null);
  if (!source) return null;
  return {
    email,
    name: source.name.trim() || email.split("@")[0]!,
    phone: source.phone,
    locale: source.locale,
    bookings: 0,
    sessions: 0,
    upcoming: null,
    lastSession: null,
    firstBooked: source.createdAt,
    paidPaise: seesMoney ? 0 : null,
    services: [],
  };
};
