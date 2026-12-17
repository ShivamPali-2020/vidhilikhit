import { JOURNEY_STEPS } from "./journey";
import { istDay, istStart } from "./periods";

/**
 * The Live page's rules (docs/dashboard/SKILL.md → Live): how close a live
 * visitor is to booking, and the stretches Recent visitors covers. Pure, so
 * it's tested.
 */

/** How often the Live page asks who's on the website (only while it shows). */
export const LIVE_REFRESH_MS = 15_000;
/** How often the menu's Live badge asks how many are on the website (only while the dashboard shows). */
export const LIVE_BADGE_MS = 30_000;
/** Live: seen in the last 2 minutes (as `insights_live()` counts). */
export const LIVE_WINDOW_MS = 2 * 60_000;

/** Still on the website: seen (a beacon or a ping) in the last 2 minutes; null once they left. */
export const isLive = (seenAt: string | null, now: number): boolean => seenAt !== null && now - Date.parse(seenAt) < LIVE_WINDOW_MS;

/** How far a live visitor has got: booked (or paid), close to booking (a booking page, a time, details, Pay, a plan's payment), a chat or call, or nothing yet. */
export type Closeness = "booked" | "booking" | "chat" | null;

const BOOKED = JOURNEY_STEPS.booked | JOURNEY_STEPS.paid;
const BOOKING = JOURNEY_STEPS.book | JOURNEY_STEPS.time | JOURNEY_STEPS.details | JOURNEY_STEPS.contact | JOURNEY_STEPS.pay | JOURNEY_STEPS.plan;
const CHAT = JOURNEY_STEPS.whatsapp | JOURNEY_STEPS.call;

export const closeness = (steps: number): Closeness => ((steps & BOOKED) !== 0 ? "booked" : (steps & BOOKING) !== 0 ? "booking" : (steps & CHAT) !== 0 ? "chat" : null);

/** Recent visitors' stretches: today (India day), or the last 7 or 30 days including today. */
export const LIVE_SPANS = ["today", "7d", "30d"] as const;
export type LiveSpan = (typeof LIVE_SPANS)[number];

/** A stretch's start (midnight India time) and end (a minute from now, so the latest visits are in). */
export const spanRange = (span: LiveSpan, now: number): { from: string; to: string } => {
  const back = span === "today" ? 0 : span === "7d" ? 6 : 29;
  return { from: new Date(istStart(istDay(now - back * 86_400_000))).toISOString(), to: new Date(now + 60_000).toISOString() };
};
