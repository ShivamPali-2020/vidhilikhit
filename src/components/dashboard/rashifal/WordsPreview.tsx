"use client";

import { BriefcaseBusiness, Heart, HeartPulse, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { scrollBehavior } from "@/components/common/astro/use-birth-tool";
import { cn } from "@/lib/utils/cn";
import type { LifeArea, Locale, RashifalReading, UiDictionary } from "@/types";

const AREAS: readonly { area: LifeArea; icon: LucideIcon }[] = [
  { area: "love", icon: Heart },
  { area: "career", icon: BriefcaseBusiness },
  { area: "health", icon: HeartPulse },
  { area: "money", icon: Wallet },
];

/** Which part of the reading the sentence with the cursor became. */
export type PreviewHit = { paragraph: number | null; area: LifeArea | null };

const hitClass = "rounded-xl bg-brand-gold/15 ring-1 ring-brand-gold/50 -mx-2 px-2 py-1";

/**
 * A reading as the website words it, with the sentence being edited lit up
 * (and scrolled to inside `scrollRoot`, the preview's own scrolling box).
 */
export function WordsPreview({
  reading,
  hit,
  locale,
  labels,
  scrollRoot,
}: {
  reading: RashifalReading;
  hit: PreviewHit | null;
  locale: Locale;
  labels: UiDictionary["horoscope"];
  scrollRoot?: React.RefObject<HTMLElement | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const hitKey = hit ? `${hit.paragraph}:${hit.area}:${reading.rashi}:${reading.period}` : "";

  useEffect(() => {
    const root = scrollRoot?.current;
    const target = box.current?.querySelector<HTMLElement>("[data-hit]");
    if (!root || !target) return;
    const top = target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 24;
    root.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
  }, [hitKey, scrollRoot]);

  return (
    <div ref={box} lang={locale}>
      <div className="space-y-3 text-sm leading-relaxed text-fg">
        {reading.paragraphs.map((paragraph, index) => {
          const lit = hit?.paragraph === index;
          return (
            <p key={index} data-hit={lit || undefined} className={cn("transition-colors duration-300", lit && hitClass)}>
              {paragraph}
            </p>
          );
        })}
      </div>
      <ul className="mt-4 space-y-2.5 border-t border-border pt-4">
        {AREAS.map(({ area, icon: Icon }) => {
          const lit = hit?.area === area;
          const score = reading.areas[area].score;
          return (
            <li key={area} data-hit={lit || undefined} className={cn("transition-colors duration-300", lit && hitClass)}>
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Icon className="size-3.5 text-accent-ink" aria-hidden />
                  {labels.areas[area]}
                </span>
                <span className="flex gap-0.5" aria-hidden>
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span key={step} className={cn("h-1 w-3 rounded-full", step <= score ? "bg-brand-gold" : "bg-border")} />
                  ))}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{reading.areas[area].text}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
