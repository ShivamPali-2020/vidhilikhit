import type { OfferResult, PlansInsights } from "@/types";
import type { Sentence } from "./pulse";

/**
 * Insights → Offers & plans (docs/dashboard/SKILL.md → Insights → Offers &
 * plans): each offer's cost per new client and share of the bars, the
 * takeaway, and the renewal rate. Pure, so it's tested.
 */

export type OfferRow = OfferResult & {
  /** The discount given for each new client it won (owners; null without either). */
  costPerNew: number | null;
  /** Its bar against the biggest: money brought in for owners, uses for the team (0–1). */
  share: number;
};

/** Offers as the tab lists them (in the database's order), with their cost per new client and bar. */
export const offerRows = (offers: readonly OfferResult[]): OfferRow[] => {
  const value = (offer: OfferResult) => offer.paise ?? offer.uses;
  const most = Math.max(0, ...offers.map(value));
  return offers.map((offer) => ({
    ...offer,
    costPerNew: offer.discount === null || offer.newClients === 0 ? null : Math.round(offer.discount / offer.newClients),
    share: most > 0 ? value(offer) / most : 0,
  }));
};

/** An offer needs this many new clients before the takeaway names it. */
export const TAKEAWAY_NEW = 2;

/** One sentence: the offer that won the most new clients (with at least two), and for owners what each cost. */
export const offersTakeaway = (offers: readonly OfferResult[], money: (paise: number) => string): Sentence | null => {
  const best = offerRows(offers)
    .filter((offer) => offer.newClients >= TAKEAWAY_NEW)
    .sort((a, b) => b.newClients - a.newClients || (a.costPerNew ?? 0) - (b.costPerNew ?? 0) || a.name.localeCompare(b.name))[0];
  if (!best) return null;
  return best.costPerNew === null
    ? { key: "team", values: { name: best.name, count: best.newClients } }
    : { key: "owner", values: { name: best.name, count: best.newClients, cost: money(best.costPerNew) } };
};

/** The share of plans that ended in the period whose clients started another (whole percent; null when none ended). */
export const renewalRate = (renewals: PlansInsights["plans"]["renewals"]): number | null =>
  renewals.ended > 0 ? Math.round((renewals.renewed / renewals.ended) * 100) : null;
