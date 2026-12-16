import type { JourneyFlowLink, JourneyInsights, JourneyOutcome, JourneyPathStep } from "@/types";
import { JOURNEY_STEPS, type JourneyStep } from "./journey";

/**
 * The Journey tab's path and Flow (docs/dashboard/SKILL.md → Insights →
 * Journey). Each step counts the visits that reached it or any later step, so
 * the path only narrows. The bits are the same in SQL (`journey_path()`); a
 * database test checks. Pure, so it's tested.
 */

const bits = (...steps: JourneyStep[]) => steps.reduce((mask, step) => mask | JOURNEY_STEPS[step], 0);

const PAID = bits("paid", "booked");
const PAYING = PAID | bits("pay", "failed");
const DETAILS = PAYING | bits("details", "contact");
const TIME = DETAILS | bits("time");
const BOOK = TIME | bits("book");
const CONSULTATION = BOOK | bits("consultation");
const LOOKED = CONSULTATION | bits("consultations");

/** The path, in order: its step, the bits that count, and its phase (looking → booking → paying → paid) for colour. */
export const PATH_STEPS: readonly { step: JourneyPathStep; mask: number; phase: 1 | 2 | 3 | 4 }[] = [
  { step: "visits", mask: 0, phase: 1 },
  { step: "looked", mask: LOOKED, phase: 1 },
  { step: "consultation", mask: CONSULTATION, phase: 1 },
  { step: "book", mask: BOOK, phase: 2 },
  { step: "time", mask: TIME, phase: 2 },
  { step: "details", mask: DETAILS, phase: 2 },
  { step: "pay", mask: PAYING, phase: 3 },
  { step: "booked", mask: PAID, phase: 4 },
];

/** The Flow's outcomes, from least to furthest (and SQL `journey_outcome()`'s order of checks, reversed). */
export const OUTCOMES: readonly JourneyOutcome[] = ["looked", "book", "chat", "booked"];

/** How far a visit got, for the Flow: booked, else chatted or called, else a booking page, else looked around. */
export const outcomeOf = (steps: number): JourneyOutcome =>
  (steps & PAID) !== 0 ? "booked" : (steps & bits("whatsapp", "call")) !== 0 ? "chat" : (steps & BOOK) !== 0 ? "book" : "looked";

export type PathRow = {
  step: JourneyPathStep;
  phase: 1 | 2 | 3 | 4;
  visits: number;
  /** Share of the first step (the bar's width), 0–100. */
  share: number;
  /** Visits that got to the step before but not this one (0 for the first). */
  left: number;
  /** Of the step before, the share that came on to this one (null for the first, or when the one before had none). */
  kept: number | null;
  /** The period before: its visits, and its share of its own first step (null without one). */
  before: number | null;
  beforeShare: number | null;
  /**
   * The step where the largest share of the visits that got to the one before
   * went no further. Not the first step: many visits come for the home page,
   * an article or a free tool, so "didn't look at consultations" says little.
   */
  biggestDrop: boolean;
};

/** Fewest visits at a step before its drop can be the biggest (so 1 of 2 leaving isn't "the biggest drop"). */
export const DROP_FLOOR = 5;

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/**
 * The path ready to draw. The daily totals (older periods) count visitors per
 * day per step, so a step can come out above the one before: the bars then
 * stop at the step before, and nothing "left".
 */
export const pathRows = (path: JourneyInsights["path"], before: JourneyInsights["before"]): PathRow[] => {
  const count = (list: JourneyInsights["path"] | null, step: JourneyPathStep) => list?.find((row) => row.step === step)?.visits ?? null;
  const first = count(path, "visits") ?? 0;
  const firstBefore = count(before, "visits");
  let previous: number | null = null;
  const rows = PATH_STEPS.map(({ step, phase }) => {
    const raw = count(path, step) ?? 0;
    const visits = previous === null ? raw : Math.min(raw, previous);
    const was = count(before, step);
    const row: PathRow = {
      step,
      phase,
      visits,
      share: share(visits, first),
      left: previous === null ? 0 : previous - visits,
      kept: previous === null || previous === 0 ? null : share(visits, previous),
      before: was,
      beforeShare: was === null || firstBefore === null ? null : share(was, firstBefore),
      biggestDrop: false,
    };
    previous = visits;
    return row;
  });
  let worst = -1;
  let worstRate = 0;
  rows.forEach((row, at) => {
    if (at <= 1) return;
    const from = rows[at - 1]!.visits;
    if (from < DROP_FLOOR || row.left === 0) return;
    const rate = row.left / from;
    if (rate > worstRate) {
      worstRate = rate;
      worst = at;
    }
  });
  if (worst > 0) rows[worst]!.biggestDrop = true;
  return rows;
};

/** Fewest visits before the path says anything in words. */
export const TAKEAWAY_FLOOR = 20;

export type JourneyTakeaway = { key: "dropAt" | "noBookings"; values: Record<string, string | number> } | null;

/**
 * The path's one line: where most people stop ("Most people stop before
 * choosing a time: 58% of those who opened a booking page went no further"),
 * or nothing with too few visits.
 */
export const journeyTakeaway = (rows: readonly PathRow[], stepName: (step: JourneyPathStep) => string): JourneyTakeaway => {
  const first = rows[0]?.visits ?? 0;
  if (first < TAKEAWAY_FLOOR) return null;
  const drop = rows.findIndex((row) => row.biggestDrop);
  if (drop > 0) {
    const row = rows[drop]!;
    const from = rows[drop - 1]!;
    return { key: "dropAt", values: { step: stepName(row.step), from: stepName(from.step), percent: Math.round((row.left / from.visits) * 100) } };
  }
  if ((rows.at(-1)?.visits ?? 0) === 0) return { key: "noBookings", values: { count: first.toLocaleString("en-IN") } };
  return null;
};

export type FlowGraph = {
  /** Sources on the left (most visits first), outcomes on the right (in `OUTCOMES` order). */
  nodes: { id: string; kind: "source" | "outcome"; key: string; visits: number }[];
  links: { source: string; target: string; value: number; from: string; outcome: JourneyOutcome }[];
};

/** The Flow as a Sankey's nodes and links (`s:<source>` → `o:<outcome>`); empty links are left out. */
export const flowGraph = (flow: readonly JourneyFlowLink[]): FlowGraph => {
  const bySource = new Map<string, number>();
  const byOutcome = new Map<JourneyOutcome, number>();
  for (const link of flow) {
    if (link.visits <= 0) continue;
    bySource.set(link.source, (bySource.get(link.source) ?? 0) + link.visits);
    byOutcome.set(link.outcome, (byOutcome.get(link.outcome) ?? 0) + link.visits);
  }
  const sources = [...bySource.entries()].sort((a, b) => (a[0] === "other" ? 1 : b[0] === "other" ? -1 : b[1] - a[1] || a[0].localeCompare(b[0])));
  return {
    nodes: [
      ...sources.map(([key, visits]) => ({ id: `s:${key}`, kind: "source" as const, key, visits })),
      ...OUTCOMES.filter((outcome) => byOutcome.has(outcome)).map((outcome) => ({ id: `o:${outcome}`, kind: "outcome" as const, key: outcome, visits: byOutcome.get(outcome)! })),
    ],
    links: flow.filter((link) => link.visits > 0).map((link) => ({ source: `s:${link.source}`, target: `o:${link.outcome}`, value: link.visits, from: link.source, outcome: link.outcome })),
  };
};
