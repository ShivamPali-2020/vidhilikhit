"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import type { ChartProps } from "./charts/chart-types";
import { NorthIndianChart } from "./charts/NorthIndianChart";
import { SouthIndianChart } from "./charts/SouthIndianChart";

/** The two chart drawing styles. */
export type ChartStyle = "north" | "south";

const STORAGE_KEY = "vl-chart-style";

const readStyle = (): ChartStyle => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "south" ? "south" : "north";
  } catch {
    return "north";
  }
};

/** The visitor's chart style, remembered in this browser (North Indian by default). */
export const useChartStyle = () => {
  const [style, setStyle] = useState<ChartStyle>(() => (typeof window === "undefined" ? "north" : readStyle()));
  const update = (next: ChartStyle) => {
    setStyle(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  };
  return [style, update] as const;
};

/** Draws a chart in the chosen style. */
export function Chart({ style, ...props }: ChartProps & { style: ChartStyle }) {
  return style === "south" ? <SouthIndianChart {...props} /> : <NorthIndianChart {...props} />;
}

type ChartStyleToggleProps = {
  value: ChartStyle;
  onChange: (style: ChartStyle) => void;
  labels: UiDictionary["tools"]["kundli"];
};

/** North / South Indian switch. */
export function ChartStyleToggle({ value, onChange, labels }: ChartStyleToggleProps) {
  return (
    <div
      role="group"
      aria-label={labels.chartStyle}
      className="inline-flex rounded-full border border-border bg-surface p-1 text-sm"
    >
      {(["north", "south"] as const).map((style) => (
        <button
          key={style}
          type="button"
          aria-pressed={value === style}
          onClick={() => onChange(style)}
          className={cn(
            "rounded-full px-3.5 py-1.5 font-medium transition-colors",
            value === style ? "bg-primary text-on-primary" : "text-muted hover:text-fg",
          )}
        >
          {labels[style]}
        </button>
      ))}
    </div>
  );
}
