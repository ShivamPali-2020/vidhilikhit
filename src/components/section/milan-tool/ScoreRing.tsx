"use client";

import { m } from "motion/react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { reportPalette } from "@/lib/pdf/report-theme";
import { cn } from "@/lib/utils/cn";

type ScoreRingProps = {
  score: number;
  max: number;
  /** "out of 36". */
  caption: string;
  /** Draw it already full (PDF report, where nothing animates). */
  still?: boolean;
  /** `night`: ivory text and a faint track, for the indigo match band. */
  tone?: "default" | "night";
  className?: string;
};

/** A gold ring that fills to the guna score, with the number in the middle. */
export function ScoreRing({ score, max, caption, still, tone = "default", className }: ScoreRingProps) {
  const night = tone === "night";
  return (
    <div className={cn("relative aspect-square", className)}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        {/* The PDF renderer ignores CSS on SVG shapes, so the still (PDF) ring uses fixed colours. */}
        <circle
          cx={60}
          cy={60}
          r={52}
          fill="none"
          stroke={still ? reportPalette.border : "currentColor"}
          className={still ? undefined : night ? "text-brand-ivory/15" : "text-border"}
          strokeWidth={10}
        />
        {still ? (
          <circle
            cx={60}
            cy={60}
            r={52}
            pathLength={1}
            strokeDasharray={`${score / max} 1`}
            fill="none"
            stroke={reportPalette.gold}
            strokeWidth={10}
            strokeLinecap="round"
          />
        ) : (
          <m.circle
            cx={60}
            cy={60}
            r={52}
            fill="none"
            stroke="currentColor"
            className="text-brand-gold"
            strokeWidth={10}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: score / max }}
            transition={{ duration: 1.4, ease: EASE_OUT_SOFT }}
          />
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={cn("font-display text-5xl font-semibold leading-none", night ? "text-brand-ivory" : "text-fg")}>
          {score}
        </span>
        <span className={cn("mt-1 text-sm", night ? "text-brand-lavender" : "text-muted")}>{caption}</span>
      </p>
    </div>
  );
}
