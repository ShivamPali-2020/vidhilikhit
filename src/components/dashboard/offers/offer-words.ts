import { fillTemplate, formatDateTime, formatPaise } from "@/lib/format";
import { isLive } from "@/lib/offers/pricing";
import type { ClientTag, Offer, OfferDiscount } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { IST } from "../parts";

type Labels = DashboardContent["offers"];

/** Where an offer stands now. */
export type OfferState = "live" | "paused" | "scheduled" | "ended" | "usedUp" | "archived";

export const offerState = (offer: Offer, uses: number, now: number): OfferState => {
  if (offer.archivedAt) return "archived";
  if (offer.endsAt && Date.parse(offer.endsAt) <= now) return "ended";
  if (offer.maxUses !== null && uses >= offer.maxUses) return "usedUp";
  if (offer.paused) return "paused";
  if (!isLive(offer, now)) return "scheduled";
  return "live";
};

/** The list's tab for a state: running (paused too), coming up, ended. */
export const tabOf = (state: OfferState): keyof Labels["tabs"] =>
  state === "live" || state === "paused" ? "live" : state === "scheduled" ? "scheduled" : "ended";

/** "15% off, at most ₹600", "₹500 off", "Free". */
export const discountText = (discount: OfferDiscount, labels: Labels) => {
  if (discount.type === "flat") return fillTemplate(labels.discount.flat, { amount: formatPaise(discount.flatPaise, "en") });
  if (discount.percent >= 100 && discount.maxDiscountPaise === null) return labels.discount.free;
  return discount.maxDiscountPaise
    ? fillTemplate(labels.discount.cap, { percent: discount.percent, amount: formatPaise(discount.maxDiscountPaise, "en") })
    : fillTemplate(labels.discount.percent, { percent: discount.percent });
};

/** "every consultation", "every combo", "Career consultation", "3 consultations". */
export const scopeText = (offer: Pick<Offer, "services" | "appliesTo">, names: Record<string, string>, labels: Labels) => {
  if (offer.services === null) return offer.appliesTo === "singles" ? labels.everySingle : offer.appliesTo === "combos" ? labels.everyCombo : offer.appliesTo === "plans" ? labels.everyPlan : labels.every;
  if (offer.services.length === 1) return names[offer.services[0] ?? ""] ?? offer.services[0] ?? "";
  return fillTemplate(labels.some, { count: offer.services.length });
};

/** "Everyone", "Loyal clients", "Tag: Family", "4 chosen clients". */
export const audienceText = (offer: Pick<Offer, "audience" | "tagId" | "chosen">, tags: ClientTag[], labels: Labels) => {
  const a = labels.audiences;
  if (offer.audience === "tag") {
    const tag = tags.find((item) => item.id === offer.tagId);
    return tag ? fillTemplate(a.tag, { tag: tag.name }) : a.tagGone;
  }
  if (offer.audience === "chosen") return fillTemplate(a.chosen, { count: offer.chosen.length });
  return a[offer.audience];
};

/** "until 9 Nov, 11:59 pm" or "no end date". */
export const untilText = (offer: Pick<Offer, "endsAt">, labels: Labels) =>
  offer.endsAt ? fillTemplate(labels.until, { date: formatDateTime(offer.endsAt, "en", IST) }) : labels.noEnd;
