import type { DashboardBooking, RequestStanding } from "@/types";

/** Whether two bookings' times overlap, the gap after each included. */
const overlap = (a: DashboardBooking, b: DashboardBooking) =>
  Date.parse(a.startsAt) < Date.parse(b.busyUntil) && Date.parse(b.startsAt) < Date.parse(a.busyUntil);

/**
 * How a request's time stands: already confirmed for someone else (so it can
 * only be confirmed at another time), and which other requests want an
 * overlapping time. Several clients may ask for the same time; the owner picks.
 */
export const requestStanding = (request: DashboardBooking, requests: DashboardBooking[], confirmed: DashboardBooking[]): RequestStanding => ({
  takenBy: confirmed.find((session) => session.id !== request.id && overlap(request, session)) ?? null,
  others: requests.filter((other) => other.id !== request.id && overlap(request, other)),
});
