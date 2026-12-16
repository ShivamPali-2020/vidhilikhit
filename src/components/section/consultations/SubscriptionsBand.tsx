"use client";

import { Crown, MessageCircle } from "lucide-react";
import { m } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/common/Button";
import { inViewOnce, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { PlanCard } from "@/components/common/plans/PlanCard";
import { api } from "@/lib/api/client";
import { whatsappHref } from "@/lib/booking";
import { BOOKING_CHAT } from "@/lib/insights/journey";
import { fillTemplate, formatPaise } from "@/lib/format";
import { planWordsIn } from "@/lib/subscriptions/plans";
import { cn } from "@/lib/utils/cn";
import type { Locale, OfferLabels, PlanLabels, PublicPlan, UiDictionary } from "@/types";

const PlanCheckout = lazy(() => import("./PlanCheckout").then((module) => ({ default: module.PlanCheckout })));

type SubscriptionsBandProps = {
  labels: PlanLabels;
  offerLabels: OfferLabels;
  /** Consultation names in this language, by slug (for each plan's lines). */
  names: Record<string, string>;
  locale: Locale;
  /** Phone field labels, for the online purchase dialog. */
  phoneLabels: UiDictionary["phone"];
  /** Online booking mode: each plan can be bought and paid online; otherwise the action is a WhatsApp enquiry. */
  canBuy?: boolean;
  /**
   * `band`: a framed band with its heading (the Consultations page) - hidden
   * when there are no plans. `page`: just the grid for the standalone
   * `/plans/` page (its own heading above) - shows the empty message instead.
   */
  variant?: "band" | "page";
};

/**
 * The subscription plans shown on the website (docs/subscriptions/SKILL.md →
 * Public plans), loaded from `GET /api/plans`. Each is a `PlanCard` whose
 * action is a WhatsApp enquiry (no online payment yet): the client messages
 * Siddhesh, who assigns the plan by hand. On the Consultations page it's a
 * framed band that hides when there are no plans; on `/plans/` it's the grid.
 */
export function SubscriptionsBand({ labels, offerLabels, names, locale, phoneLabels, canBuy = false, variant = "band" }: SubscriptionsBandProps) {
  const [plans, setPlans] = useState<PublicPlan[] | null>(null);
  // The plan whose online-purchase dialog is open.
  const [buying, setBuying] = useState<{ id: string; name: string; payPaise: number } | null>(null);

  useEffect(() => {
    let active = true;
    api.publicPlans().then(
      (response) => active && setPlans(response.plans),
      () => active && setPlans([]),
    );
    return () => {
      active = false;
    };
  }, []);

  // The band hides until it has plans; the page shows its empty message instead.
  if (plans === null || plans.length === 0) {
    return variant === "page" && plans?.length === 0 ? <p className="mt-8 text-pretty text-muted">{labels.empty}</p> : null;
  }

  const cards = (
    <m.ul
      variants={staggerVariants(0.06)}
      initial="hidden"
      whileInView="visible"
      viewport={{ ...inViewOnce, amount: "some" }}
      className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3", variant === "page" ? "mt-8" : "mt-4")}
    >
      {plans.map((plan) => {
        const name = planWordsIn(plan.name, locale);
        // The enquiry quotes what they'd pay (after any plan sale).
        const payPaise = plan.pricePaise - Math.min(plan.pricePaise, plan.offer?.offPaise ?? 0);
        const message = fillTemplate(labels.enquiry, { plan: name, price: formatPaise(payPaise, locale) });
        return (
          <m.li key={plan.id} variants={riseVariants} className="flex">
            <PlanCard
              name={name}
              description={planWordsIn(plan.description, locale) || undefined}
              ribbon={planWordsIn(plan.ribbon, locale) || undefined}
              pricePaise={plan.pricePaise}
              worthPaise={plan.worthPaise}
              offer={plan.offer}
              validity={plan.validity}
              lines={plan.lines}
              names={names}
              labels={labels}
              offerLabels={offerLabels}
              locale={locale}
              className="w-full"
              action={
                canBuy ? (
                  <Button onClick={() => setBuying({ id: plan.id, name, payPaise })} className="w-full">
                    <Crown className="size-4" aria-hidden />
                    {labels.checkout.buy}
                  </Button>
                ) : (
                  <a href={whatsappHref(message)} {...BOOKING_CHAT} target="_blank" rel="noopener noreferrer" className={cn(buttonClasses(), "w-full")}>
                    <MessageCircle className="size-4" aria-hidden />
                    {labels.enquire}
                  </a>
                )
              }
            />
          </m.li>
        );
      })}
    </m.ul>
  );

  const dialog = buying ? (
    <Suspense fallback={null}>
      <PlanCheckout plan={buying} labels={labels.checkout} phoneLabels={phoneLabels} locale={locale} onClose={() => setBuying(null)} />
    </Suspense>
  ) : null;

  if (variant === "page")
    return (
      <>
        {cards}
        {dialog}
      </>
    );

  return (
    <section
      id="plans"
      aria-labelledby="plans-band-title"
      className="relative mt-12 scroll-mt-24 overflow-hidden rounded-[2rem] border border-brand-gold/30 bg-[radial-gradient(80%_120%_at_100%_0%,rgb(var(--c-accent)/0.16),transparent_60%)] p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold ring-1 ring-brand-gold/40">
          <Crown className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 id="plans-band-title" className="font-display text-xl font-semibold text-fg sm:text-2xl">
            {labels.bandTitle}
          </h3>
          <p className="mt-0.5 text-pretty text-sm text-muted">{labels.bandText}</p>
        </div>
      </div>
      {cards}
      {dialog}
    </section>
  );
}
