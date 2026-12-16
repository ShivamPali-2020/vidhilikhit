import type { AttentionItem, Pace, PulseInsights, RowsList } from "@/types";
import { trendOf } from "./view";

/**
 * Insights' Pulse band and Needs attention, laid out (docs/dashboard/SKILL.md
 * → Insights → Command centre): which numbers show and in what order, the
 * visit → booking rate, the On pace bar, the plain-words summary, and which
 * warnings someone has already seen. Pure, so it's tested; the database adds
 * up the numbers.
 */

export type MetricKey = "money" | "bookings" | "sessions" | "visitors" | "signedIn" | "rate";

export type Metric = {
  key: MetricKey;
  now: number;
  /** Null when there's nothing to compare with (the rate with no visitors before). */
  before: number | null;
  /** The small trend line (empty for numbers without one). */
  series: number[];
  /** The list the number opens. */
  list: RowsList;
  /** Is it a best ever? */
  best: boolean;
};

/** Bookings from website visits as a share of visitors, to one decimal (null with no visitors). */
export const visitRate = (fromVisits: number, visitors: number): number | null => (visitors > 0 ? Math.round((fromVisits / visitors) * 1000) / 10 : null);

/**
 * The Pulse numbers in order. The first is the hero (Money in for owners,
 * Bookings for the team). Signed-in clients only while the visits are kept
 * (null before), the rate only once there are visitors.
 */
export const pulseMetrics = (pulse: PulseInsights): Metric[] => {
  const { now, before, series } = pulse;
  const of = (key: "visitors" | "bookings" | "sessions" | "money") => series.map((row) => Number(row[key] ?? 0));
  const metrics: Metric[] = [];
  if (pulse.owner && now.money !== null) {
    metrics.push({ key: "money", now: now.money, before: before.money, series: of("money"), list: "money", best: pulse.best.money === true });
  }
  metrics.push({ key: "bookings", now: now.bookings, before: before.bookings, series: of("bookings"), list: "bookings", best: pulse.best.bookings });
  metrics.push({ key: "sessions", now: now.sessions, before: before.sessions, series: of("sessions"), list: "sessions", best: false });
  metrics.push({ key: "visitors", now: now.visitors, before: before.visitors, series: of("visitors"), list: "visits", best: pulse.best.visitorsDay !== null });
  if (now.signedIn !== null) metrics.push({ key: "signedIn", now: now.signedIn, before: before.signedIn, series: [], list: "signedIn", best: false });
  const rate = visitRate(now.fromVisits, now.visitors);
  if (rate !== null) metrics.push({ key: "rate", now: rate, before: visitRate(before.fromVisits, before.visitors), series: [], list: "fromVisits", best: false });
  return metrics;
};

export type PaceStatus = "none" | "reached" | "onTrack" | "short";

export type PaceView = {
  /** Each part's width as a share of the bar (0–100). */
  parts: { key: "received" | "waiting" | "expected"; value: number; width: number }[];
  /** Where the goal sits on the bar (0–100), or null without one. */
  goalAt: number | null;
  status: PaceStatus;
  /** How much short of the goal the pace is (0 when on track). */
  short: number;
};

/** The On pace bar: received, payment links waiting and expected, against the goal (the bar stretches to whichever is bigger). */
export const paceView = (pace: Pace): PaceView => {
  const goal = pace.goal !== null && pace.goal > 0 ? pace.goal : null;
  const expected = pace.expected ?? 0;
  const scale = Math.max(pace.total, goal ?? 0, 1);
  const width = (value: number) => Math.round((Math.max(0, value) / scale) * 1000) / 10;
  return {
    parts: [
      { key: "received", value: pace.received, width: width(pace.received) },
      { key: "waiting", value: pace.waiting, width: width(pace.waiting) },
      { key: "expected", value: expected, width: width(expected) },
    ],
    goalAt: goal === null ? null : width(goal),
    status: goal === null ? "none" : pace.received >= goal ? "reached" : pace.total >= goal ? "onTrack" : "short",
    short: goal === null ? 0 : Math.max(0, goal - pace.total),
  };
};

export type Sentence = { key: string; values: Record<string, string | number> };

/**
 * The summary under the Pulse numbers: at most three sentences, in order of
 * what matters: a record, how bookings went, the pace against the goal
 * (owners, this month), requests waiting, a big change in visitors. Nothing
 * when the period had nothing in it. Words live in dashboard.json →
 * `insights.summary.<key>`; numbers come formatted.
 */
export const pulseSummary = (
  pulse: PulseInsights,
  attention: readonly AttentionItem[],
  format: { count: (value: number) => string; money: (paise: number) => string },
): Sentence[] => {
  const { now, before } = pulse;
  const sentences: Sentence[] = [];
  if (pulse.best.bookings) sentences.push({ key: "bestBookings", values: { bookings: format.count(now.bookings) } });
  else if (pulse.best.money && now.money !== null) sentences.push({ key: "bestMoney", values: { money: format.money(now.money) } });

  if (!pulse.best.bookings && (now.bookings > 0 || before.bookings > 0)) {
    const trend = trendOf(now.bookings, before.bookings);
    const bookings = format.count(now.bookings);
    if (trend.tone === "fresh") sentences.push({ key: "bookingsFirst", values: { bookings } });
    else if (trend.tone === "up" && trend.percent >= 10) sentences.push({ key: "bookingsUp", values: { bookings, percent: trend.percent } });
    else if (trend.tone === "down" && trend.percent >= 10) sentences.push({ key: "bookingsDown", values: { bookings, percent: trend.percent } });
    else sentences.push({ key: "bookingsSteady", values: { bookings } });
  }

  if (pulse.pace) {
    const view = paceView(pulse.pace);
    const days = pulse.pace.daysLeft;
    if (view.status === "reached") sentences.push({ key: "goalReached", values: { goal: format.money(pulse.pace.goal ?? 0) } });
    else if (view.status === "onTrack") sentences.push({ key: "goalOnTrack", values: { total: format.money(pulse.pace.total), goal: format.money(pulse.pace.goal ?? 0) } });
    else if (view.status === "short") sentences.push({ key: "goalShort", values: { short: format.money(view.short), days } });
    else if (pulse.pace.total > 0) sentences.push({ key: "pace", values: { total: format.money(pulse.pace.total) } });
  }

  const waiting = attention.find((item) => item.key === "requests");
  if (waiting) sentences.push({ key: waiting.value === 1 ? "requestWaiting" : "requestsWaiting", values: { count: format.count(waiting.value) } });

  if (now.visitors >= 20 || before.visitors >= 20) {
    const trend = trendOf(now.visitors, before.visitors);
    if (trend.tone === "up" && trend.percent >= 20) sentences.push({ key: "visitorsUp", values: { visitors: format.count(now.visitors), percent: trend.percent } });
    if (trend.tone === "down" && trend.percent >= 20) sentences.push({ key: "visitorsDown", values: { visitors: format.count(now.visitors), percent: trend.percent } });
  }
  return sentences.slice(0, 3);
};

// ---------------------------------------------------------------------------
// "Got it" on warnings, kept in this browser
// ---------------------------------------------------------------------------

/** Where "Got it" is kept (localStorage), per browser. */
export const SEEN_KEY = "vl-insights-seen";
const WEEK = 7 * 24 * 60 * 60_000;

export type Seen = Record<string, { until: number; value: number }>;

/** A warning's own name: a quiet source by which source it is. */
export const seenKey = (item: Pick<AttentionItem, "key" | "source">): string => (item.key === "source" && item.source ? `source:${item.source}` : item.key);

/** What was kept, read safely (anything broken is dropped). */
export const parseSeen = (raw: string | null): Seen => {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(
        (entry): entry is [string, { until: number; value: number }] =>
          typeof entry[1] === "object" && entry[1] !== null && Number.isFinite((entry[1] as { until?: unknown }).until) && Number.isFinite((entry[1] as { value?: unknown }).value),
      ),
    );
  } catch {
    return {};
  }
};

/** Got it hides a warning for 7 days, unless it got worse since (fewer visitors; more of anything else). To-dos never hide. */
export const isSeen = (seen: Seen, item: AttentionItem, now: number): boolean => {
  if (item.kind !== "warning") return false;
  const kept = seen[seenKey(item)];
  if (!kept || kept.until <= now) return false;
  return item.key === "visitors" ? item.value >= kept.value : item.value <= kept.value;
};

/** "Got it" on a warning: kept for 7 days with how bad it was; anything past its week is dropped. */
export const markSeen = (seen: Seen, item: AttentionItem, now: number): Seen => ({
  ...Object.fromEntries(Object.entries(seen).filter(([, kept]) => kept.until > now)),
  [seenKey(item)]: { until: now + WEEK, value: item.value },
});
