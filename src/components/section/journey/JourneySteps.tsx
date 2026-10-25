"use client";

import {
  ArrowRight,
  CalendarCheck,
  CreditCard,
  ListChecks,
  MessageCircle,
  ScrollText,
  Video,
  type LucideIcon,
} from "lucide-react";
import { m, type Variants } from "motion/react";
import { inViewOnce, revealTransition, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { cn } from "@/lib/utils/cn";
import type { JourneyContent } from "@/types";
import type { journeyIcons } from "./journey.schema";

type JourneyStepsProps = { steps: JourneyContent["steps"] };

/** Desktop columns per step count (full class names so Tailwind generates them). */
const COLUMNS: Record<number, string> = {
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

const ICONS: Record<(typeof journeyIcons)[number], LucideIcon> = {
  choose: ListChecks,
  details: MessageCircle,
  payment: CreditCard,
  calendar: CalendarCheck,
  meet: Video,
  remedies: ScrollText,
};

/**
 * Each arrow leans on a moment after the one before, so the row reads left to
 * right. The delay sits inside the animation value (a separate delay class would
 * be reset by it). Full class names so Tailwind generates them.
 */
const NUDGES = [
  "motion-safe:animate-nudge",
  "motion-safe:animate-[nudge_1.8s_ease-in-out_0.2s_infinite]",
  "motion-safe:animate-[nudge_1.8s_ease-in-out_0.4s_infinite]",
  "motion-safe:animate-[nudge_1.8s_ease-in-out_0.6s_infinite]",
  "motion-safe:animate-[nudge_1.8s_ease-in-out_0.8s_infinite]",
];

/** The icon tile springs in just after its card rises. */
const popVariants: Variants = {
  hidden: { opacity: 0, scale: 0.4, rotate: -20 },
  visible: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 260, damping: 14, delay: 0.25 } },
};

/** The step number slides in from the side. */
const numberVariants: Variants = {
  hidden: { opacity: 0, x: 12 },
  visible: { opacity: 1, x: 0, transition: { ...revealTransition, delay: 0.35 } },
};

/** Desktop arrows slide in once the card before them has risen. */
const arrowVariants: Variants = {
  hidden: { opacity: 0, x: -10, scale: 0.6 },
  visible: { opacity: 1, x: 0, scale: 1, transition: { ...revealTransition, delay: 0.4 } },
};

/** The dotted line on phones grows down towards the next card. */
const lineVariants: Variants = {
  hidden: { opacity: 0, scaleY: 0 },
  visible: { opacity: 1, scaleY: 1, transition: { ...revealTransition, delay: 0.4 } },
};

/** `1` → `01`. */
const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The steps as simple cards, read at a glance: a gold icon tile, title, one
 * line of text and an outlined step number; the last step (the outcome) is
 * picked out in indigo. A row joined by small arrows on desktop, a column
 * joined by a dotted line on phones.
 *
 * Motion, all gentle and never tied to scrolling: on first view the cards rise
 * one after another, each icon springs in and the arrows slide in. Then the
 * arrows lean on in a slow left-to-right wave, a gold ring breathes from the
 * last step's icon and a soft sheen crosses its card. Hover lifts a card and
 * tilts its icon. Loops are `motion-safe:` only; reduced motion also drops the
 * entrance movement (`MotionProvider`), leaving fades.
 */
export function JourneySteps({ steps }: JourneyStepsProps) {
  return (
    <m.ol
      variants={staggerVariants(0.1)}
      initial="hidden"
      whileInView="visible"
      viewport={inViewOnce}
      className={cn("mx-auto mt-12 grid max-w-2xl gap-4 lg:max-w-none", COLUMNS[steps.length])}
    >
      {steps.map((step, index) => {
        const Icon = step.icon ? ICONS[step.icon] : null;
        const last = index === steps.length - 1;
        return (
          <m.li key={step.title} variants={riseVariants} className="group relative">
            <div
              className={cn(
                "relative flex h-full gap-4 rounded-3xl border p-5 transition duration-300 hover:-translate-y-1 lg:flex-col lg:gap-5 lg:p-6",
                // The last step, what the client takes home, is picked out in night-sky indigo.
                last
                  ? "border-brand-gold/30 bg-brand-indigo shadow-[0_24px_50px_-30px_theme(colors.brand.indigo)]"
                  : "border-border bg-surface hover:border-accent-ink/30 hover:shadow-[0_20px_40px_-28px_rgb(var(--c-primary)/0.5)]",
              )}
            >
              {last ? (
                // A soft light sweeping across the card now and then.
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-3xl bg-[linear-gradient(110deg,transparent_42%,theme(colors.brand.ivory/12%)_50%,transparent_58%)] bg-[length:250%_100%] bg-no-repeat motion-safe:animate-shimmer"
                />
              ) : null}
              {/* Two layers: Framer Motion springs the outer one in, CSS tilts the inner one on hover. */}
              <m.span variants={popVariants} className="relative shrink-0">
                <span
                  className={cn(
                    "grid size-12 place-items-center rounded-2xl bg-brand-gold text-brand-indigo transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110",
                    last ? "motion-safe:animate-halo" : "shadow-[0_10px_24px_-12px_theme(colors.brand.gold)]",
                  )}
                >
                  {Icon ? <Icon className="size-6" aria-hidden /> : <span className="font-display text-lg font-bold">{index + 1}</span>}
                </span>
              </m.span>
              {/* Outlined step number in the corner. */}
              <m.span
                variants={numberVariants}
                aria-hidden
                className={cn(
                  "absolute right-5 top-4 font-display text-3xl font-bold leading-none text-transparent lg:right-6 lg:top-6 lg:text-4xl",
                  last
                    ? "[-webkit-text-stroke:1.5px_theme(colors.brand.gold/60%)]"
                    : "[-webkit-text-stroke:1.5px_rgb(var(--c-accent-ink)/0.45)]",
                )}
              >
                {pad(index + 1)}
              </m.span>
              <div className="relative min-w-0 pr-12 lg:pr-0">
                <h3 className={cn("font-display text-lg font-bold tracking-tight", last ? "text-brand-ivory" : "text-fg")}>
                  {step.title}
                </h3>
                <p className={cn("mt-1.5 text-pretty text-[0.95rem] leading-relaxed", last ? "text-brand-lavender" : "text-muted")}>
                  {step.text}
                </p>
              </div>
            </div>

            {last ? null : (
              <>
                {/* Phones: a dotted line down to the next card, under the icon. */}
                <m.span
                  variants={lineVariants}
                  aria-hidden
                  className="absolute -bottom-4 left-[2.6875rem] h-4 origin-top border-l-2 border-dotted border-accent-ink/50 lg:hidden"
                />
                {/* Desktop: a small arrow over the gap to the next card. */}
                <m.span
                  variants={arrowVariants}
                  aria-hidden
                  className="absolute -right-6 top-9 z-10 hidden size-8 place-items-center rounded-full border border-border bg-bg text-accent-ink lg:grid"
                >
                  <ArrowRight className={cn("size-4", NUDGES[index])} />
                </m.span>
              </>
            )}
          </m.li>
        );
      })}
    </m.ol>
  );
}
