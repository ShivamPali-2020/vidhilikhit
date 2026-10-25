"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import { RemedyArt } from "@/components/common/art/RemedyArt";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { cn } from "@/lib/utils/cn";
import type { Locale, RemedyId } from "@/types";

/** What a flip card shows (plain data, safe to send to the browser). */
export type RemedyCardData = {
  id: RemedyId;
  name: string;
  tagline: string;
  description: string;
  relatedName: string;
  relatedHref: string;
};

type RemedyFlipCardProps = {
  card: RemedyCardData;
  labels: { reveal: string; back: string; related: string };
  locale: Locale;
};

/**
 * A card that turns over: the front shows the remedy's sacred-geometry drawing,
 * the back its description and the consultation where it is prescribed.
 * The hidden face is `inert`, so keyboard and screen-reader users only meet
 * the side that is showing. With reduced motion it switches without turning.
 */
export function RemedyFlipCard({ card, labels, locale }: RemedyFlipCardProps) {
  const [flipped, setFlipped] = useState(false);
  const face =
    "absolute inset-0 flex flex-col rounded-3xl border p-6 [backface-visibility:hidden] [-webkit-backface-visibility:hidden]";

  return (
    <div className="group h-[24rem] [perspective:1400px]">
      <div
        className={cn(
          "relative size-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] motion-reduce:transition-none",
          flipped && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front */}
        <div inert={flipped} className={cn(face, "items-center justify-between border-border bg-surface text-center")}>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-6 h-40 rounded-full bg-[radial-gradient(closest-side,rgb(var(--c-accent)/0.22),transparent)]"
          />
          <RemedyArt
            remedy={card.id}
            className="relative mt-4 size-36 text-accent-ink transition-transform duration-1000 group-hover:rotate-[24deg] motion-reduce:transition-none"
          />
          <div>
            <h3 className="font-display text-2xl font-semibold text-fg">{card.name}</h3>
            <p className="mt-1 text-sm text-muted">{card.tagline}</p>
          </div>
          <button
            type="button"
            onClick={() => setFlipped(true)}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-fg transition-colors hover:border-accent-ink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label={`${labels.reveal}: ${card.name}`}
          >
            {labels.reveal}
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>

        {/* Back */}
        <div
          inert={!flipped}
          className={cn(face, "border-accent-ink/30 bg-subtle [transform:rotateY(180deg)]")}
        >
          <div className="flex items-center gap-3">
            <RemedyArt remedy={card.id} className="size-10 shrink-0 text-accent-ink" />
            <h3 className="font-display text-2xl font-semibold text-fg">{card.name}</h3>
          </div>
          <p className="mt-4 overflow-y-auto text-pretty text-sm leading-relaxed text-muted">{card.description}</p>
          <div className="mt-auto pt-4">
            <p className="text-xs font-semibold text-muted">{labels.related}</p>
            <LocalizedLink
              href={card.relatedHref}
              locale={locale}
              className="mt-1 inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline"
            >
              {card.relatedName}
              <ArrowRight className="size-4" aria-hidden />
            </LocalizedLink>
            <button
              type="button"
              onClick={() => setFlipped(false)}
              className="mt-4 flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              {labels.back}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
