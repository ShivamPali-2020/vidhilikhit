"use client";

import { m } from "motion/react";
import { useState } from "react";
import { inViewOnce, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { cn } from "@/lib/utils/cn";
import type { Locale, ServiceCategory } from "@/types";
import { ConsultationCard } from "./ConsultationCard";
import { ConsultationMenu } from "./ConsultationMenu";
import type { ConsultationCardData, ConsultationLabels } from "./types";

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
};

/**
 * Filter chips + consultation cards. Choosing a life area re-reveals the
 * matching cards with a short stagger. In `carousel` layout (home) phones get
 * every consultation at once as a compact menu (`ConsultationMenu`), and the
 * cards are a grid from `md` up.
 */
export function ConsultationExplorer({ cards, labels, categories, layout, limit, locale, opening = false }: ConsultationExplorerProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const matches = (chip: Filter) => (card: ConsultationCardData) => (chip === "combo" ? Boolean(card.combo) : chip === "all" || card.categories.includes(chip));
  const matching = cards.filter(matches(filter));
  const visible = filter === "all" ? cards.slice(0, limit ?? cards.length) : matching;
  const hasCombos = cards.some((card) => card.combo);
  const chips: Filter[] = categories.length > 0 ? ["all", ...(hasCombos ? (["combo"] as const) : []), ...categories] : [];

  return (
    <div className={opening ? "mt-6 md:mt-8" : "mt-12"}>
      {chips.length > 0 ? (
        <div
          role="group"
          aria-label={labels.filter}
          // Bleeds to the screen edge on phones so the chip row can scroll sideways.
          className={cn(
            "-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0",
            opening ? "sm:justify-start" : "sm:justify-center",
          )}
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
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-surface text-muted hover:border-accent-ink/50 hover:text-fg",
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

      <m.ul
        // A new list per filter, so the matching cards animate in afresh.
        key={filter}
        variants={staggerVariants(0.06)}
        initial="hidden"
        // Opening the page, the cards are on the first screen: they come in at once. Elsewhere, once the list
        // is reached; a share of a long list (nine cards in a column on a phone) may never be on screen, so any part counts.
        {...(opening ? { animate: "visible" } : { whileInView: "visible", viewport: { ...inViewOnce, amount: "some" as const } })}
        className={cn(
          opening ? "mt-4 md:mt-8" : "mt-8",
          layout === "carousel"
            ? "hidden gap-6 pt-3 md:grid md:grid-cols-2 lg:grid-cols-3"
            : "grid gap-6 pt-3 sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {visible.map((card) => (
          <m.li key={card.slug} variants={riseVariants}>
            <ConsultationCard card={card} labels={labels} locale={locale} />
          </m.li>
        ))}
      </m.ul>
    </div>
  );
}
