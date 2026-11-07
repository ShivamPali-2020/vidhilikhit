import { fillTemplate, formatDayMonth, formatPaise } from "@/lib/format";
import type { Locale, OfferDiscount, OfferLabels, PublicOffer } from "@/types";
import { coversService, discountFor } from "./pricing";

const IST_OFFSET = 330 * 60_000;

/** "₹500 off", "15% off (up to ₹600)", or "Free" for 100%. */
export const discountWords = (discount: OfferDiscount, labels: OfferLabels, locale: Locale): string => {
  if (discount.type === "flat") return fillTemplate(labels.flatOff, { amount: formatPaise(discount.flatPaise, locale) });
  if (discount.percent >= 100 && discount.maxDiscountPaise === null) return labels.free;
  const off = fillTemplate(labels.percentOff, { percent: discount.percent });
  return discount.maxDiscountPaise ? `${off} ${fillTemplate(labels.upTo, { amount: formatPaise(discount.maxDiscountPaise, locale) })}` : off;
};

/** The last day an offer runs, in India (one ending at midnight ran through the day before): "2026-11-09". */
export const lastDayOf = (endsAt: string) => new Date(Date.parse(endsAt) - 1 + IST_OFFSET).toISOString().slice(0, 10);

/** "until 9 November", or null for an offer with no end date. */
export const untilWords = (endsAt: string | null, labels: OfferLabels, locale: Locale): string | null =>
  endsAt ? fillTemplate(labels.ends, { date: formatDayMonth(lastDayOf(endsAt), locale) }) : null;

/**
 * What a consultation saves, in a word or two for its badge: "20% off",
 * "₹500 off" or "Free". Never more than it really saves: a capped percent
 * shows the amount, and without the offer's terms (the dashboard's preview)
 * the percent is rounded down.
 */
export const savingWords = (
  regularPaise: number,
  salePaise: number,
  discount: OfferDiscount | null,
  labels: OfferLabels,
  locale: Locale,
): string | null => {
  const saved = regularPaise - salePaise;
  if (!(saved > 0)) return null;
  if (salePaise === 0) return labels.free;
  const amount = fillTemplate(labels.flatOff, { amount: formatPaise(saved, locale) });
  if (discount?.type === "flat") return amount;
  if (discount?.type === "percent") {
    return discount.maxDiscountPaise !== null && saved >= discount.maxDiscountPaise
      ? amount
      : fillTemplate(labels.percentOff, { percent: discount.percent });
  }
  const percent = Math.floor((saved * 100) / regularPaise);
  return percent > 0 ? fillTemplate(labels.percentOff, { percent }) : amount;
};

/** A code from the banner that would lower this consultation's price: "20% off with code DIWALI", or null. */
export const codeWords = (offers: readonly PublicOffer[], slug: string, regularPaise: number, labels: OfferLabels, locale: Locale, combo = false): string | null => {
  for (const offer of offers) {
    if (offer.kind !== "code" || !offer.code || !coversService(offer, slug, combo)) continue;
    const off = discountFor(offer.discount, regularPaise);
    const words = savingWords(regularPaise, regularPaise - off, offer.discount, labels, locale);
    if (words) return fillTemplate(labels.withCode, { discount: words, code: offer.code });
  }
  return null;
};
