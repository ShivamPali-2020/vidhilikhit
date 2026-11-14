import type { OfferDiscount, OfferRule } from "../../types/offers.ts";

/**
 * How an offer prices a consultation (docs/offers/SKILL.md). Pure and
 * self-contained, shared by the backend (which charges it), the website
 * (sale prices) and the dashboard (the editor's price table), so all three
 * agree to the rupee.
 */

const RUPEE = 100;

/** Codes: uppercase letters, digits and hyphens, 3 to 20 (the database checks the same). */
export const OFFER_CODE = /^[A-Z0-9-]{3,20}$/;

/** A code as typed, the way it's stored: trimmed, spaces gone, uppercase. Null when it can't be one. */
export const normalizeCode = (typed: string): string | null => {
  const code = typed.trim().replace(/\s+/g, "").toUpperCase();
  return OFFER_CODE.test(code) ? code : null;
};

/**
 * What an offer takes off a price, in whole rupees: a percentage rounded to
 * the rupee (then at most its cap), or a fixed amount; never more than the
 * price (100% off: free). Prices are whole rupees, so what's left is free
 * or at least ₹1 (gateways take nothing smaller).
 */
export const discountFor = (discount: OfferDiscount, pricePaise: number): number => {
  if (!(pricePaise > 0)) return 0;
  const off =
    discount.type === "percent"
      ? Math.min(Math.round((pricePaise * discount.percent) / 100 / RUPEE) * RUPEE, discount.maxDiscountPaise ?? Number.POSITIVE_INFINITY)
      : Math.floor(discount.flatPaise / RUPEE) * RUPEE;
  const capped = Math.min(Math.max(off, 0), pricePaise);
  const left = pricePaise - capped;
  // A price that isn't whole rupees could leave a few paise: that's free.
  return left > 0 && left < RUPEE ? pricePaise : capped;
};

/** Why an offer can't be used now, or null when it can. */
export const notLiveReason = (rule: Pick<OfferRule, "startsAt" | "endsAt" | "paused" | "archivedAt">, now: number): "paused" | "not_started" | "ended" | null => {
  if (rule.archivedAt) return "ended";
  if (rule.endsAt && Date.parse(rule.endsAt) <= now) return "ended";
  if (rule.paused) return "paused";
  if (Date.parse(rule.startsAt) > now) return "not_started";
  return null;
};

/** Whether an offer runs now (started, not ended, not paused or archived). */
export const isLive = (rule: Pick<OfferRule, "startsAt" | "endsAt" | "paused" | "archivedAt">, now: number) => notLiveReason(rule, now) === null;

/**
 * Whether an offer is for a consultation: one it picked, or with none picked
 * all of them, the single ones only, or the combos only (`appliesTo`).
 */
export const coversService = (rule: Pick<OfferRule, "services" | "appliesTo">, slug: string, combo = false) =>
  rule.appliesTo === "plans" ? false : rule.services !== null ? rule.services.includes(slug) : rule.appliesTo === "all" || rule.appliesTo === (combo ? "combos" : "singles");

/**
 * Whether an offer covers a subscription plan: only a `plans`-scope offer,
 * and either all plans (`services` null) or this plan's id listed. A
 * consultation-scope offer never covers a plan.
 */
export const coversPlan = (rule: Pick<OfferRule, "services" | "appliesTo">, planId: string) =>
  rule.appliesTo === "plans" && (rule.services === null || rule.services.includes(planId));

/** One offer per booking: the one that takes most off (the first of equals, so a typed code wins a tie). */
export const bestOffer = <T extends { discountPaise: number }>(candidates: readonly T[]): T | null =>
  candidates.reduce<T | null>((best, candidate) => (best === null || candidate.discountPaise > best.discountPaise ? candidate : best), null);
