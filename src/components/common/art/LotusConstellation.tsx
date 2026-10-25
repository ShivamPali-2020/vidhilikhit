"use client";

import { m } from "motion/react";
import { cn } from "@/lib/utils/cn";
import { EASE_OUT_SOFT } from "../motion/presets";

/** Stars of the lotus, on a 400×340 grid: three upright petals, two flaring ones, and water below. */
const STARS: [number, number][] = [
  [200, 290],
  [168, 180],
  [200, 56],
  [232, 180],
  [120, 230],
  [88, 118],
  [280, 230],
  [312, 118],
  [48, 252],
  [24, 176],
  [352, 252],
  [376, 176],
  [110, 314],
  [290, 314],
];

/** Index of the brightest star (the tip of the centre petal). */
const BRIGHTEST = 2;

/** Constellation lines joining the stars into a lotus. */
const LINES =
  "M200 290 L168 180 L200 56 L232 180 Z " +
  "M200 290 L120 230 L88 118 L168 180 " +
  "M200 290 L280 230 L312 118 L232 180 " +
  "M200 290 L48 252 L24 176 L120 230 " +
  "M200 290 L352 252 L376 176 L280 230 " +
  "M110 314 L290 314";

type LotusConstellationProps = { className?: string };

/**
 * Stars that join into a lotus when scrolled into view (final call to action).
 * The lines draw themselves once; with reduced motion they simply appear.
 */
export function LotusConstellation({ className }: LotusConstellationProps) {
  return (
    <svg viewBox="0 0 400 340" fill="none" className={cn("overflow-visible", className)} aria-hidden>
      <m.path
        d={LINES}
        stroke="currentColor"
        strokeWidth={1.2}
        strokeLinejoin="round"
        className="opacity-50"
        initial={{ pathLength: 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 2.6, ease: EASE_OUT_SOFT }}
      />
      {STARS.map(([cx, cy], index) => (
        <m.circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={index === BRIGHTEST ? 5.5 : 3.5}
          className="fill-brand-gold"
          initial={{ opacity: 0, scale: 0 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, delay: 0.1 * index, ease: EASE_OUT_SOFT }}
        />
      ))}
    </svg>
  );
}
