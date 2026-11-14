"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fillTemplate } from "@/lib/format";
import type { Review } from "@/types";
import { ReviewCard, type ReviewLabels } from "./ReviewCard";

const INITIAL_WALL = 12;
const WALL_STEP = 12;

export type WallItem = { review: Review; serviceName?: string };

/**
 * Progressive reveal for the static `/reviews/` wall: renders the initial batch
 * in SSR/SSG HTML and reveals `WALL_STEP` more reviews per click without
 * bloating first paint.
 */
export function ReviewsWall({
  items,
  labels,
  regionLabel,
  totalStories,
}: {
  items: WallItem[];
  labels: ReviewLabels;
  regionLabel: string;
  totalStories: number;
}) {
  const regionId = useId();
  const [visible, setVisible] = useState(INITIAL_WALL);
  const shown = items.slice(0, visible);
  const remaining = items.length - shown.length;

  return (
    <div>
      <div
        id={regionId}
        role="region"
        aria-label={regionLabel}
        tabIndex={0}
        className="-mx-4 mt-6 flex snap-x snap-mandatory items-start gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent md:mx-0 md:mt-8 md:block md:columns-2 md:gap-5 md:overflow-visible md:px-0 md:pb-0 lg:columns-3 [&::-webkit-scrollbar]:hidden"
      >
        {shown.map(({ review, serviceName }) => (
          <div key={review.id} className="w-[85%] shrink-0 snap-center md:mb-5 md:w-full md:break-inside-avoid">
            <ReviewCard review={review} serviceName={serviceName} labels={labels} />
          </div>
        ))}
      </div>
      {remaining > 0 ? (
        <div className="mt-8 flex flex-col items-center gap-2 text-center">
          <p className="text-xs tabular-nums text-muted" aria-live="polite">
            {fillTemplate(labels.showing, { shown: shown.length + 1, total: totalStories })}
          </p>
          <Button
            type="button"
            variant="secondary"
            aria-controls={regionId}
            onClick={() => setVisible((count) => Math.min(items.length, count + WALL_STEP))}
          >
            {fillTemplate(labels.showMore, { count: Math.min(WALL_STEP, remaining) })}
            <ChevronDown className="size-4" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

