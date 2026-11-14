"use client";

import { Layers } from "lucide-react";
import { m } from "motion/react";
import { lazy, Suspense, useState } from "react";
import { inViewOnce, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { sectionLayout } from "@/lib/catalog/consultation-sections";
import { cn } from "@/lib/utils/cn";
import type { Locale, ServiceCategory } from "@/types";
import { ConsultationCard } from "./ConsultationCard";
import { ConsultationMenu } from "./ConsultationMenu";
import type { PlanByEmailLabels } from "./PlanByEmailDialog";
import type { ConsultationCardData, ConsultationLabels } from "./types";

const PlanByEmailDialog = lazy(() => import("./PlanByEmailDialog").then((module) => ({ default: module.PlanByEmailDialog })));

/** A life area, all of them, or the combos (a chip only while there are any). */
type Filter = ServiceCategory | "all" | "combo";

type ConsultationExplorerProps = {
  cards: ConsultationCardData[];
  labels: ConsultationLabels;
  /** Chips to offer; empty hides the filter row. */
  categories: readonly ServiceCategory[];
  layout: "carousel" | "grid";
  /** Cards shown while the "All" chip is selected. */
  limit?: number;
  locale: Locale;
  /** Opening the page: closer to the title, chips aligned with it. */
  opening?: boolean;
  /** When present, each card offers "Have a plan? Book free" (the no-login plan-credit dialog). */
  planCredit?: PlanByEmailLabels;
};

/**
 * Filter chips + consultation cards. Choosing a life area re-reveals the
 * matching cards with a short stagger. In `carousel` layout (home) phones get
 * every consultation at once as a compact menu (`ConsultationMenu`), and the
 * cards are a grid from `md` up. In `grid` layout (the Consultations page)
 * with every consultation showing, the page reads in bands: **Single
 * consultations** first, then a **Packages** band for combos, then (Phase B)
 * subscription plans - each shown only when it has something.
 */
export function ConsultationExplorer({ cards, labels, categories, layout, limit, locale, opening = false, planCredit }: ConsultationExplorerProps) {
  const [filter, setFilter] = useState<Filter>("all");
  // The consultation whose no-login "Book free with your plan" dialog is open.
  const [creditFor, setCreditFor] = useState<{ slug: string; name: string } | null>(null);
  const planProps = planCredit ? { planTrigger: planCredit.labels.trigger, onBookWithPlan: (card: ConsultationCardData) => setCreditFor({ slug: card.slug, name: card.name }) } : null;
  const matches = (chip: Filter) => (card: ConsultationCardData) => (chip === "combo" ? Boolean(card.combo) : chip === "all" || card.categories.includes(chip));
  const matching = cards.filter(matches(filter));
  const visible = filter === "all" ? cards.slice(0, limit ?? cards.length) : matching;
  const hasCombos = cards.some((card) => card.combo);
  const chips: Filter[] = categories.length > 0 ? ["all", ...(hasCombos ? (["combo"] as const) : []), ...categories] : [];

  // The Consultations page with everything showing: split into bands (singles, then combos).
  const banded = layout === "grid" && filter === "all";
  const singles = banded ? cards.filter((card) => !card.combo) : visible;
  const combos = banded ? cards.filter((card) => card.combo) : [];
  const sect = sectionLayout({ singles: singles.length, combos: combos.length, plans: 0 });

  const Heading = opening ? "h2" : "h3";
  // Reveal: on the opening screen the cards come in at once; elsewhere once the band is reached.
  const reveal = opening ? { animate: "visible" as const } : { whileInView: "visible" as const, viewport: { ...inViewOnce, amount: "some" as const } };
  const gridClass =
    layout === "carousel" ? "hidden gap-6 pt-3 md:grid md:grid-cols-2 lg:grid-cols-3" : "grid gap-6 pt-3 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className={opening ? "mt-6 md:mt-8" : "mt-12"}>
      {chips.length > 0 ? (
        <div
          role="group"
          aria-label={labels.filter}
          // Bleeds to the screen edge on phones so the chip row can scroll sideways.
          className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0", opening ? "sm:justify-start" : "sm:justify-center")}
        >
          {chips.map((chip) => {
            const active = chip === filter;
            const count = cards.filter(matches(chip)).length;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setFilter(chip)}
                aria-pressed={active}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-300",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-muted hover:border-accent-ink/50 hover:text-fg",
                )}
              >
                {chip === "combo" ? labels.combo.filter : labels.categories[chip]}
                <span className={cn("text-xs", active ? "opacity-80" : "opacity-60")}>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {layout === "carousel" ? (
        // Phones: the whole list, short rows (the limit is for the grid of big cards).
        <ConsultationMenu key={`menu-${filter}`} cards={matching} labels={labels} locale={locale} className="mt-6 md:hidden" />
      ) : null}

      {/* Single consultations - first; its heading shows only when a band sits below it. */}
      {sect.showSingles ? (
        <>
          {sect.labelSingles ? <Heading className={cn("font-display text-xl font-semibold text-fg sm:text-2xl", opening ? "mt-4 md:mt-8" : "mt-8")}>{labels.combo.singles}</Heading> : null}
          <m.ul
            key={`singles-${filter}`}
            variants={staggerVariants(0.06)}
            initial="hidden"
            {...reveal}
            className={cn(gridClass, sect.labelSingles ? "mt-4" : opening ? "mt-4 md:mt-8" : "mt-8")}
          >
            {singles.map((card) => (
              <m.li key={card.slug} variants={riseVariants}>
                <ConsultationCard card={card} labels={labels} locale={locale} {...(planProps ? { planTrigger: planProps.planTrigger, onBookWithPlan: () => planProps.onBookWithPlan(card) } : {})} />
              </m.li>
            ))}
          </m.ul>
        </>
      ) : null}

      {/* Packages - the combos, in a highlighted band below the singles. */}
      {sect.showCombos ? (
        <section
          aria-labelledby="packages-title"
          className="relative mt-12 overflow-hidden rounded-[2rem] border border-accent-ink/25 bg-[radial-gradient(80%_120%_at_0%_0%,rgb(var(--c-accent)/0.14),transparent_60%)] p-4 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold ring-1 ring-brand-gold/40">
              <Layers className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <Heading id="packages-title" className="font-display text-xl font-semibold text-fg sm:text-2xl">
                {labels.combo.packages}
              </Heading>
              <p className="mt-0.5 text-pretty text-sm text-muted">{labels.combo.packagesText}</p>
            </div>
          </div>
          <m.ul
            variants={staggerVariants(0.06)}
            initial="hidden"
            {...reveal}
            // One column on phones (no sideways scroll), a grid from `sm` - like the singles.
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {combos.map((card) => (
              <m.li key={card.slug} variants={riseVariants}>
                <ConsultationCard card={card} labels={labels} locale={locale} {...(planProps ? { planTrigger: planProps.planTrigger, onBookWithPlan: () => planProps.onBookWithPlan(card) } : {})} />
              </m.li>
            ))}
          </m.ul>
        </section>
      ) : null}

      {planCredit && creditFor ? (
        <Suspense fallback={null}>
          <PlanByEmailDialog service={creditFor} {...planCredit} locale={locale} onClose={() => setCreditFor(null)} />
        </Suspense>
      ) : null}
    </div>
  );
}
