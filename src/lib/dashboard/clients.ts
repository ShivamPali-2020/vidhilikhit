import type { ClientSummary, DashboardBooking, PaymentEntry } from "@/types";

/**
 * The Clients and Payments pages' sums, worked out from bookings and
 * payments the dashboard already reads (owners see every row; team members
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
    const held = list.filter((booking) => booking.status === "completed" || (booking.status === "confirmed" && Date.parse(booking.endsAt) <= now));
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

/** One CSV cell: quoted when it holds a comma, quote or line break; formulas defused for spreadsheets. */
const cell = (value: string | number): string => {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Rupees with two decimals, as accountants expect ("3299.00"). */
const rupees = (paise: number) => (paise / 100).toFixed(2);

/**
 * Payments as CSV for a spreadsheet or the accountant: one row each, with
 * the booking, the client, the amounts in rupees and the Razorpay id. Dates
 * and times are India time.
 */
export const paymentsCsv = (
  payments: readonly PaymentEntry[],
  labels: { headers: readonly string[]; statuses: Record<string, string>; serviceName: (slug: string) => string },
  formatInstant: (instant: string) => string,
): string => {
  const rows = payments.map((payment) => [
    formatInstant(payment.capturedAt ?? payment.failedAt ?? payment.createdAt),
    payment.reference,
    payment.clientName,
    payment.clientEmail,
    labels.serviceName(payment.serviceSlug),
    formatInstant(payment.startsAt),
    rupees(payment.amountPaise),
    rupees(payment.refundedPaise),
    rupees(netPaise(payment, payment.amountPaise)),
    labels.statuses[payment.status] ?? payment.status,
    payment.method ?? "",
    payment.razorpayPaymentId ?? "",
  ]);
  return [labels.headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
};
