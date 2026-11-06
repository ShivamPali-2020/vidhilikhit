"use client";

import { useId } from "react";
import { cn } from "@/lib/utils/cn";
import { LOCKUP, SPRITE, WORDMARK } from "./Logo";

// The lockup's layout, in the traced logo's own units (as `Logo variant="lockup"`).
const WIDTH = LOCKUP.height + LOCKUP.gap + WORDMARK.width;
const WORD_X = LOCKUP.height + LOCKUP.gap;
const WORD_Y = (LOCKUP.height - WORDMARK.height) / 2;
/** Where "VIDHILIKHIT" ends and "by Nakshatra Astrology" begins, in the wordmark's units (the gap between the lines). */
const NAME_BOTTOM = 440;
/** The mandala's centre; the `[transform-origin:380px_380px]` classes below are this point. */
const CENTRE = LOCKUP.height / 2;

type AnimatedLogoProps = {
  /** Accessible name. Omit for decorative use (the logo is then hidden from screen readers). */
  title?: string;
  className?: string;
};

/**
 * The header's logo, alive. When the page opens, the mandala blooms open
 * within a soft gold glow, the name rises into place from below its line and
 * the tagline slides in after it. Then a band of gold light crosses the name
 * every few seconds while the mandala keeps turning (a full turn every 24 s,
 * on phones and computers alike) and its glow breathes. On
 * hover (the parent link is a `group`) the mandala turns a third further and
 * the light crosses at once.
 *
 * The shapes are the traced logo's, untouched: the name and the tagline are
 * the one wordmark shown twice, each copy clipped to its own line, so they
 * can move separately. CSS only, so it plays before JavaScript loads; still
 * for visitors who prefer reduced motion. Each motion of the mandala is on
 * its own layer, because each sets `transform`.
 */
export function AnimatedLogo({ title, className }: AnimatedLogoProps) {
  // Unique per logo, and safe inside url(#…).
  const id = useId().replace(/[^\w-]/g, "");
  const ref = (name: string) => `${id}-${name}`;
  const word = { href: `${SPRITE}#wordmark`, x: WORD_X, y: WORD_Y, width: WORDMARK.width, height: WORDMARK.height };
  const lineTop = WORD_Y + NAME_BOTTOM;
  const a11y = title ? { role: "img", "aria-label": title } : { "aria-hidden": true };

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${WIDTH} ${LOCKUP.height}`} className={cn("shrink-0 overflow-visible", className)} {...a11y}>
      {title ? <title>{title}</title> : null}
      <defs>
        <radialGradient id={ref("glow")} className="text-brand-gold">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ref("light")} className="text-brand-gold">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.5" stopColor="currentColor" stopOpacity="0.95" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
        <clipPath id={ref("name")}>
          <rect x={WORD_X - 20} y={0} width={WORDMARK.width + 40} height={lineTop} />
        </clipPath>
        <clipPath id={ref("line")}>
          <rect x={WORD_X - 20} y={lineTop} width={WORDMARK.width + 40} height={LOCKUP.height - lineTop + 20} />
        </clipPath>
        {/* The light shows only on the letters. */}
        <mask id={ref("letters")} maskUnits="userSpaceOnUse" x={WORD_X - 20} y={0} width={WORDMARK.width + 40} height={LOCKUP.height}>
          <use {...word} className="text-white" />
        </mask>
      </defs>

      {/* The mandala: its glow breathing; it blooms open, turns further on hover, and keeps turning all the while. */}
      <circle cx={CENTRE} cy={CENTRE} r={CENTRE} fill={`url(#${ref("glow")})`} className="[transform-origin:380px_380px] motion-safe:animate-glow" />
      <g className="[transform-origin:380px_380px] motion-safe:animate-bloom">
        <g className="transition-transform duration-1000 ease-out [transform-origin:380px_380px] motion-safe:group-hover:rotate-[120deg]">
          <g className="[transform-origin:380px_380px] motion-safe:animate-logo-turn">
            <use href={`${SPRITE}#mark`} width={LOCKUP.height} height={LOCKUP.height} className="text-fg dark:text-brand-gold" />
          </g>
        </g>
      </g>

      {/* "VIDHILIKHIT" rising into place, then "by Nakshatra Astrology" sliding in. */}
      <g clipPath={`url(#${ref("name")})`}>
        <g className="motion-safe:animate-logo-name">
          <use {...word} className="text-fg" />
        </g>
      </g>
      <g clipPath={`url(#${ref("line")})`}>
        <g className="motion-safe:animate-logo-line">
          <use {...word} className="text-fg" />
        </g>
      </g>

      {/* A slanted band of gold light crossing the letters (it waits off to the left). */}
      <g mask={`url(#${ref("letters")})`}>
        <g transform="skewX(-20)">
          <rect
            x={-900}
            y={-200}
            width={700}
            height={LOCKUP.height + 400}
            fill={`url(#${ref("light")})`}
            className="motion-safe:animate-logo-sweep motion-safe:group-hover:animate-logo-sweep-once"
          />
        </g>
      </g>
    </svg>
  );
}
