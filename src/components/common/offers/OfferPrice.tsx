"use client";

import { Sparkles } from "lucide-react";
import { useSale } from "@/hooks/use-live-offers";
import { formatInr, formatPaise } from "@/lib/format";
import { priceLadder } from "@/lib/offers/ladder";
import { untilWords } from "@/lib/offers/words";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels } from "@/types";

/** A sale as a price shows it: the price with it, and the offer's name and end. */
export type SaleView = { pricePaise: number; offer: { name: string; endsAt: string | null } };

type OfferPriceProps = {
  slug: string;
  priceInr: number;
  locale: Locale;
  labels: OfferLabels;
  /** The price figure's own classes (size, font, colour). */
  className?: string;
  /** `stacked` (cards, a consultation's page): the regular price crossed out above, the offer's name below. `inline` (lists): "₹2,804 ₹3,299". */
  layout?: "stacked" | "inline";
  align?: "start" | "end";
  /** Shows this sale instead of the live one (null: none), e.g. the dashboard's preview of an offer being written. */
  sale?: SaleView | null;
  /** A combo's or plan's Worth (rupees): crossed out above the price when it's higher (`priceLadder`). */
  worthInr?: number | null;
};

/**
 * A consultation's price as the website shows it: as built, or while a sale
 * runs, the sale price with the regular one crossed out and the offer's name
 * and last day. A combo (or plan) with a Worth above its price shows that
 * Worth crossed out instead, so the one crossed-out figure is always where
 * the saving starts (`priceLadder`; "How you save" lists the steps). The
 * sale appears once the page has loaded (the built page is the same for
 * everyone); the price charged is always the backend's.
 */
export function OfferPrice({ slug, priceInr, locale, labels, className, layout = "stacked", align = "start", sale: given, worthInr }: OfferPriceProps) {
  const live = useSale(slug);
  const sale = given === undefined ? live : given;
  const ladder = priceLadder({ pricePaise: priceInr * 100, worthPaise: worthInr ? worthInr * 100 : null, offer: sale ? { label: sale.offer.name, offPaise: priceInr * 100 - sale.pricePaise } : null });
  const regular = formatInr(priceInr, locale);
  if (ladder.topPaise === null) return <span className={className}>{regular}</span>;
  const top = formatPaise(ladder.topPaise, locale);
  const topLabel = ladder.worthPaise ? labels.worth : labels.regular;

  const now = ladder.payPaise === 0 ? labels.free : formatPaise(ladder.payPaise, locale);
  if (layout === "inline") {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
        <span className={cn(className, "font-semibold text-accent-ink")}>
          <span className="sr-only">{labels.now}: </span>
          {now}
        </span>
        <s className="text-muted">
          <span className="sr-only">{topLabel}: </span>
          {top}
        </s>
      </span>
    );
  }

  const until = sale ? untilWords(sale.offer.endsAt, labels, locale) : null;
  return (
    <span className={cn("inline-flex max-w-full flex-col motion-safe:animate-rise", align === "end" ? "items-end text-right" : "items-start")}>
      <s className="text-sm text-muted">
        <span className="sr-only">{topLabel}: </span>
        {top}
      </s>
      <span className={className}>
        <span className="sr-only">{sale ? labels.now : labels.youPay}: </span>
        {now}
      </span>
      {sale ? (
        <span className="mt-1.5 inline-flex max-w-full items-start gap-1 rounded-2xl bg-accent/15 px-2.5 py-0.5 text-left text-[11px] font-semibold leading-snug text-accent-ink">
          <Sparkles className="mt-px size-3 shrink-0" aria-hidden />
          <span className="min-w-0">
            {sale.offer.name}
            {until ? ` · ${until}` : ""}
          </span>
        </span>
      ) : null}
    </span>
  );
}
