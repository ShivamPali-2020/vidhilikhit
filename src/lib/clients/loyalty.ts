/**
 * Who is Loyal (docs/dashboard/SKILL.md → Client types): 10 sessions held —
 * completed, or confirmed and over; paid online, paid directly or free —
 * unless an owner decided otherwise (`public.client_loyalty`). Pure, so the
 * dashboard and the backend (campaigns to Loyal clients) agree.
 */

/** Sessions held that make a client Loyal. */
export const LOYAL_SESSIONS = 10;

/** Why a client is or isn't Loyal: the count, or an owner's choice. */
export type Loyalty = { loyal: boolean; by: "count" | "owner" };

/** Whether one booking counts as a session held. */
export const sessionHeld = (booking: { status: string; endsAt: string }, now: number): boolean =>
  booking.status === "completed" || (booking.status === "confirmed" && Date.parse(booking.endsAt) <= now);

/** A client's Loyal: an owner's choice when there is one (true or false), else the count. */
export const loyaltyOf = (sessions: number, override: boolean | null | undefined): Loyalty =>
  override === true || override === false ? { loyal: override, by: "owner" } : { loyal: sessions >= LOYAL_SESSIONS, by: "count" };

/** The Loyal emails among bookings (any status; only sessions held count), with owners' choices. */
export const loyalEmails = (
  bookings: readonly { email: string; status: string; endsAt: string }[],
  overrides: ReadonlyMap<string, boolean>,
  now: number,
): Set<string> => {
  const held = new Map<string, number>();
  for (const booking of bookings) {
    const email = booking.email.toLowerCase();
    if (sessionHeld(booking, now)) held.set(email, (held.get(email) ?? 0) + 1);
  }
  const emails = new Set([...held.keys(), ...overrides.keys()]);
  return new Set([...emails].filter((email) => loyaltyOf(held.get(email) ?? 0, overrides.get(email)).loyal));
};
