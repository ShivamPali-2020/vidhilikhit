import type { ClientVisit } from "@/types";
import { JOURNEY_STEPS, type JourneyStep } from "./journey";

/**
 * Reading a client's signed-in visits (`client_visits()`) for their page in
 * the dashboard (docs/dashboard/insights-tracking.md → Signed-in visits).
 */

/** A traffic source's name: Direct, Other, Not known, or the site ("google" → "Google", "x" → "X"). */
export const sourceName = (key: string, words: { direct: string; other: string; unknown: string }): string => {
  if (key === "direct") return words.direct;
  if (key === "other") return words.other;
  if (key === "unknown" || key === "") return words.unknown;
  return key.length <= 2 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
};

/** Where a visit came from: the saved link's name, else the source; null when they came straight to the site. */
export const visitOrigin = (visit: Pick<ClientVisit, "source" | "linkName">, words: { direct: string; other: string; unknown: string }): string | null => {
  if (visit.linkName) return visit.linkName;
  if (visit.source === "direct") return null;
  return sourceName(visit.source, words);
};

/** The pages opened, in order, each once in a row (a page opened again later shows again). */
export const pagesOf = (events: ClientVisit["events"]): string[] => {
  const pages: string[] = [];
  for (const [, name, detail] of events) {
    if (name === "view" && detail && pages.at(-1) !== detail) pages.push(detail);
  }
  return pages;
};

/** The steps a visit can reach, furthest first: a visit shows the first it reached. */
export const FURTHEST_FIRST = ["booked", "paid", "pay", "contact", "details", "time", "book", "whatsapp", "call", "plan", "consultation", "consultations", "tool"] as const satisfies readonly JourneyStep[];
export type FurthestStep = (typeof FURTHEST_FIRST)[number];

/** How far the visit got (`FURTHEST_FIRST`), or null when it only opened pages. */
export const furthestStep = (steps: number): FurthestStep | null => FURTHEST_FIRST.find((step) => (steps & JOURNEY_STEPS[step]) !== 0) ?? null;

/** Steps that show a strong interest (marked in the list). */
export const STRONG_STEPS: readonly FurthestStep[] = ["booked", "paid", "pay", "contact", "details", "time", "book", "whatsapp", "call"];

/** Minutes on the site, rounded (0 = under a minute). */
export const minutesOf = (visit: Pick<ClientVisit, "startedAt" | "lastAt">): number => Math.max(0, Math.round((Date.parse(visit.lastAt) - Date.parse(visit.startedAt)) / 60_000));
