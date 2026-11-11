"use client";

import { ChevronDown, PiggyBank } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { useSale } from "@/hooks/use-live-offers";
import { fillTemplate, formatPaise } from "@/lib/format";
import { priceLadder } from "@/lib/offers/ladder";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels } from "@/types";
import type { SaleView } from "./OfferPrice";

type HowYouSaveProps = {
  slug: string;
  priceInr: number;
  /** A combo's or plan's Worth (rupees). */
  worthInr: number | null;
  locale: Locale;
  labels: OfferLabels;
  /** What the own price is called in the steps ("Combo price", "Plan price"). */
  bundleLabel?: string;
  /** Shows this sale instead of the live one (null: none), as `OfferPrice`. */
  sale?: SaleView | null;
  className?: string;
};

/**
 * Under a combo's (or plan's) price: "You save ₹5,000 · 25% off", and when
 * more than one thing saves (its own price and an offer), a tap-to-open
 * "How you save" with each step: Worth → combo price → the offer → You pay.
 * Nothing when nothing is saved. Uses the same `priceLadder` as the price.
 */
export function HowYouSave({ slug, priceInr, worthInr, locale, labels, bundleLabel, sale: given, className }: HowYouSaveProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const live = useSale(slug);
  const sale = given === undefined ? live : given;
  const ladder = priceLadder({
    pricePaise: priceInr * 100,
    worthPaise: worthInr ? worthInr * 100 : null,
    offer: sale ? { label: sale.offer.name, offPaise: priceInr * 100 - sale.pricePaise } : null,
  });
  if (ladder.steps.length === 0 || ladder.topPaise === null) return null;

  const chip = `${fillTemplate(labels.youSave, { amount: formatPaise(ladder.savePaise, locale) })} · ${fillTemplate(labels.percentOff, { percent: ladder.savePercent })}`;
  const several = ladder.steps.length > 1;
  const row = "flex items-baseline justify-between gap-3 tabular-nums";

  return (
    <div className={cn("text-sm", className)}>
      <p className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <PiggyBank className="size-3.5" aria-hidden />
          {chip}
        </span>
        {several ? (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={listId}
            className="inline-flex items-center gap-1 rounded-full text-xs font-semibold text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {open ? labels.hideSaving : labels.howYouSave}
            <ChevronDown className={cn("size-3.5 transition-transform duration-300", open && "rotate-180")} aria-hidden />
          </button>
        ) : null}
      </p>
      <AnimatePresence initial={false}>
        {several && open ? (
          <m.dl
            id={listId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 space-y-1.5 rounded-2xl bg-subtle/70 p-3">
              <div className={row}>
                <dt className="text-muted">{ladder.worthPaise ? labels.worth : labels.regular}</dt>
                <dd className="text-muted line-through">{formatPaise(ladder.topPaise, locale)}</dd>
              </div>
              {ladder.steps.map((step) => (
                <div key={step.kind} className={row}>
                  <dt className="min-w-0 text-emerald-800 dark:text-emerald-300">{step.kind === "bundle" ? (bundleLabel ?? labels.bundle) : (step.label ?? labels.offer)}</dt>
                  <dd className="shrink-0 font-semibold text-emerald-800 dark:text-emerald-300">−{formatPaise(step.offPaise, locale)}</dd>
                </div>
              ))}
              <div className={cn(row, "border-t border-border pt-1.5")}>
                <dt className="font-semibold text-fg">{labels.youPay}</dt>
                <dd className="font-display text-base font-semibold text-fg">{ladder.payPaise === 0 ? labels.free : formatPaise(ladder.payPaise, locale)}</dd>
              </div>
            </div>
          </m.dl>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
