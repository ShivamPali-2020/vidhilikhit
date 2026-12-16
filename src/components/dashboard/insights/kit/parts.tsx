"use client";

import { Lightbulb } from "lucide-react";
import { sparkPath } from "@/lib/insights/chart-theme";
import { percentOf } from "@/lib/insights/view";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../../DashboardShell";

/** A placeholder in the shape of what's coming, softly pulsing (still when the device asks for less motion). */
export function Shimmer({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-2xl bg-subtle motion-safe:animate-pulse", className)} />;
}

/**
 * A small trend line drawn by hand (no chart library), so the Pulse band
 * paints at once: the line in `currentColor`, a faint wash under it and a
 * ringed dot on the latest point. Decorative: the number beside it says it.
 */
export function Sparkline({ values, className, ring = "ring-surface" }: { values: readonly number[]; className?: string; ring?: string }) {
  const shape = sparkPath(values, 100, 32, 3);
  if (!shape) return <div aria-hidden className={cn("h-8", className)} />;
  return (
    <div aria-hidden className={cn("relative h-8", className)}>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="size-full overflow-visible">
        <path d={shape.area} className="fill-current opacity-10" />
        <path d={shape.line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className={cn("absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2", ring)}
        style={{ left: `${shape.last.x}%`, top: `${(shape.last.y / 32) * 100}%` }}
      />
    </div>
  );
}

/** A chart's takeaway in plain words, under it (from rules in `src/lib/insights/`, e.g. `journeyTakeaway`); nothing when there's too little to say. */
export function Takeaway({ text, className }: { text: string | null; className?: string }) {
  const { content } = useDashboard();
  if (!text) return null;
  return (
    <p className={cn("flex items-start gap-2 rounded-2xl bg-subtle/70 px-3.5 py-2.5 text-sm leading-relaxed text-fg", className)}>
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
      <span>
        <span className="sr-only">{content.insights.kit.takeaway}: </span>
        {text}
      </span>
    </p>
  );
}

/** The series colours as Tailwind classes, in their fixed order (written out whole for Tailwind). */
export const SERIES_BG = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5", "bg-chart-6", "bg-chart-7", "bg-chart-8"] as const;

/** Labels inside a series colour: white, except near-black on the light gold (slot 2). */
const SERIES_INK = ["text-white", "text-brand-indigo", "text-white", "text-white", "text-white", "text-white", "text-white", "text-white"] as const;

export type Part = { key: string; label: string; value: number; display?: string };

/**
 * One whole split into its parts (devices, languages, how booked): a 28 px
 * bar of blocks, each its share wide, with the share printed inside when
 * there's room, and the names in order underneath. Each part keeps its
 * colour by its place in `parts` (give them in a fixed order, not by size).
 */
export function SegmentedBar({ parts, label, format = (value: number) => value.toLocaleString("en-IN") }: { parts: readonly Part[]; label: string; format?: (value: number) => string }) {
  const { content } = useDashboard();
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  if (total === 0) return <p className="text-sm text-muted">{content.insights.nothing}</p>;
  return (
    <div>
      <div role="img" aria-label={`${label}: ${parts.map((part) => `${part.label} ${part.display ?? format(part.value)} (${percentOf(part.value, total)}%)`).join(", ")}`} className="flex h-7 w-full gap-0.5">
        {parts.map((part, at) => {
          const share = percentOf(part.value, total);
          if (part.value <= 0) return null;
          return (
            <span
              key={part.key}
              title={`${part.label}: ${part.display ?? format(part.value)} · ${fillTemplate(content.insights.kit.share, { percent: share })}`}
              className={cn("flex min-w-1 items-center overflow-hidden rounded px-1.5 text-xs font-semibold tabular-nums", SERIES_BG[at % SERIES_BG.length], SERIES_INK[at % SERIES_INK.length])}
              style={{ flexGrow: part.value, flexBasis: 0 }}
            >
              {share >= 12 ? `${share}%` : null}
            </span>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {parts.map((part, at) => (
          <li key={part.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2.5 rounded-sm", SERIES_BG[at % SERIES_BG.length])} />
            <span className="text-fg">{part.label}</span>
            <span className="tabular-nums">{part.display ?? format(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
