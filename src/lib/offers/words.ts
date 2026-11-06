import { fillTemplate, formatDayMonth, formatPaise } from "@/lib/format";
import type { Locale, OfferDiscount, OfferLabels } from "@/types";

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
