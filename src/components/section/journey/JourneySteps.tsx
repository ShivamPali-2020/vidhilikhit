"use client";

import { m } from "motion/react";
import type { CSSProperties } from "react";
import { inViewOnce, riseVariants, staggerVariants } from "@/components/common/motion/presets";
import { cn } from "@/lib/utils/cn";
import type { JourneyContent } from "@/types";

type JourneyStepsProps = { steps: JourneyContent["steps"] };

/** Desktop columns per step count (full class names so Tailwind generates them). */
const COLUMNS: Record<number, string> = {
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-6",
};

/** Height (px) of the desktop wave the stars sit on; stars alternate between its two levels. */
const WAVE_HEIGHT = 120;
const HIGH = 36;
const LOW = 84;

/** A smooth wave through every star's centre, in a 1000-wide coordinate space. */
const wavePath = (count: number): string => {
  const point = (i: number) => ({ x: ((i + 0.5) / count) * 1000, y: i % 2 === 0 ? HIGH : LOW });
  const first = point(0);
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < count; i += 1) {
    const prev = point(i - 1);
    const next = point(i);
    const midX = (prev.x + next.x) / 2;
    d += ` C${midX} ${prev.y} ${midX} ${next.y} ${next.x} ${next.y}`;
  }
  return d;
};

/**
 * The steps, joined by a gold constellation line that draws itself on scroll:
 * a wave across the page on desktop, a straight line down the side on phones.
 */
export function JourneySteps({ steps }: JourneyStepsProps) {
  const count = steps.length;

  return (
    <div className="relative mt-14">
      {/* Desktop: wave behind the stars. */}
      <svg
        aria-hidden
        viewBox={`0 0 1000 ${WAVE_HEIGHT}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-0 hidden w-full md:block"
        style={{ height: WAVE_HEIGHT }}
      >
        <m.path
          d={wavePath(count)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
          className="text-accent-ink/50"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={inViewOnce}
          transition={{ duration: 2.2, ease: "easeInOut" }}
        />
      </svg>
      {/* Phones: line down the left, growing from the top. */}
      <m.div
        aria-hidden
        className="absolute bottom-6 left-6 top-6 w-px origin-top bg-accent-ink/40 md:hidden"
        initial={{ scaleY: 0 }}
        whileInView={{ scaleY: 1 }}
        viewport={inViewOnce}
        transition={{ duration: 1.8, ease: "easeInOut" }}
      />

      <m.ol
        variants={staggerVariants(0.18)}
        initial="hidden"
        whileInView="visible"
        viewport={inViewOnce}
        // No column gap on desktop, so each star sits exactly where the wave expects it.
        className={cn("relative grid gap-10 md:gap-x-0", COLUMNS[count])}
      >
        {steps.map((step, index) => (
          <m.li
            key={step.title}
            variants={riseVariants}
            className="relative flex gap-5 md:block md:px-3 md:text-center"
            // The star's height on the wave alternates per step.
            style={{ "--journey-y": `${index % 2 === 0 ? HIGH : LOW}px` } as CSSProperties}
          >
            <span className="relative z-10 inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-accent-ink/40 bg-bg font-display text-xl font-semibold text-accent-ink shadow-[0_0_30px_-6px_rgb(var(--c-accent)/0.6)] md:mt-[calc(var(--journey-y)-1.5rem)]">
              {index + 1}
            </span>
            <div className="md:mt-5">
              <h3 className="font-display text-xl font-semibold text-fg">{step.title}</h3>
              <p className="mt-1.5 text-pretty leading-relaxed text-muted">{step.text}</p>
            </div>
          </m.li>
        ))}
      </m.ol>
    </div>
  );
}
