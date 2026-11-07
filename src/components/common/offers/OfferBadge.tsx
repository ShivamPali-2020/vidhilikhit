"use client";

import { Sparkles } from "lucide-react";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { saleOf } from "@/lib/offers/live";
import { codeWords, savingWords } from "@/lib/offers/words";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels } from "@/types";
import type { SaleView } from "./OfferPrice";

type OfferBadgeProps = {
  slug: string;
  /** A combo (a code for combos only shows on combos, one for single consultations only not). */
  combo?: boolean;
  priceInr: number;
  locale: Locale;
  labels: OfferLabels;
  className?: string;
  /** Shows this sale instead of the live ones (null: none), e.g. the dashboard's preview of an offer being written. */
  sale?: SaleView | null;
};

/**
 * A nudge on a consultation while an offer covers it: "20% off", "₹500 off",
 * "Free", or for a code in the banner "20% off with code DIWALI". A small
 * filled pill with a light crossing it now and then; nothing when no offer
 * applies. Like `OfferPrice`, it appears once the page has loaded.
 */
export function OfferBadge({ slug, combo = false, priceInr, locale, labels, className, sale: given }: OfferBadgeProps) {
  const offers = useLiveOffers();
  const regular = priceInr * 100;
  const live = given === undefined ? saleOf(offers, slug) : null;
  const words =
    given !== undefined
      ? given && savingWords(regular, given.pricePaise, null, labels, locale)
      : live
        ? savingWords(regular, live.pricePaise, live.offer.discount, labels, locale)
        : codeWords(offers, slug, regular, labels, locale, combo);
  if (!words) return null;

  return (
    <span
      className={cn(
        "relative inline-flex max-w-full items-center gap-1 overflow-hidden rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary shadow-[0_6px_16px_-8px_rgb(var(--c-primary)/0.8)] motion-safe:animate-rise",
        className,
      )}
    >
      <Sparkles className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{words}</span>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_35%,rgb(255_255_255/0.45)_50%,transparent_65%)] bg-[length:250%_100%] bg-no-repeat motion-safe:animate-shimmer"
      />
    </span>
  );
}
