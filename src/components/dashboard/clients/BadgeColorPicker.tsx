"use client";

import { Check } from "lucide-react";
import { BADGE_CLASS, type BadgeColor } from "@/lib/clients/badges";
import { cn } from "@/lib/utils/cn";
import type { DashboardContent } from "../dashboard.schema";

export const BADGE_COLORS: readonly BadgeColor[] = ["gold", "indigo", "emerald", "violet", "rose", "sky", "amber"];

/** Seven on-brand colour swatches used across automatic and custom badges. */
export function BadgeColorPicker({
  value,
  onChange,
  labels,
}: {
  value: BadgeColor;
  onChange: (color: BadgeColor) => void;
  labels: DashboardContent["clients"]["badges"]["colours"];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
      {BADGE_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={labels[color]}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className={cn(
            "grid size-7 place-items-center rounded-full ring-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-accent sm:size-8",
            BADGE_CLASS[color],
            value === color ? "ring-fg" : "ring-transparent",
          )}
        >
          {value === color ? <Check className="size-3.5 sm:size-4" aria-hidden /> : null}
        </button>
      ))}
    </div>
  );
}

