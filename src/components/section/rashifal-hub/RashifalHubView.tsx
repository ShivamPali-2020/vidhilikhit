"use client";

import { Sparkle } from "lucide-react";
import { useState } from "react";
import { FindRashi } from "@/components/common/astro/rashifal/FindRashi";
import { RashifalCard } from "@/components/common/astro/rashifal/RashifalCard";
import { useLiveRashifal } from "@/components/common/astro/rashifal/use-live-rashifal";
import { rashifalPeriods } from "@/config/horoscope.config";
import { useMyRashi } from "@/hooks/use-my-rashi";
import { summarize } from "@/lib/astro/rashifal-summary";
import { formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Locale, RashifalPeriod, RashifalSummary, UiDictionary } from "@/types";

type RashifalHubViewProps = {
  summaries: Record<RashifalPeriod, RashifalSummary[]>;
  names: AstroNames;
  labels: UiDictionary["horoscope"];
  formLabels: UiDictionary["tools"]["form"];
  locale: Locale;
};

/** The twelve cards for one period, refreshed if the build is out of date. The visitor's own rashi (found here, or from their profile) is marked. */
function PeriodGrid({
  period,
  initial,
  names,
  labels,
  locale,
}: Omit<RashifalHubViewProps, "summaries" | "formLabels"> & { period: RashifalPeriod; initial: RashifalSummary[] }) {
  const { items, refreshing } = useLiveRashifal(period, initial, locale, (readings) => readings.map(summarize));
  const first = items[0];
  const mine = useMyRashi().rashi;
  return (
    <div aria-busy={refreshing}>
      {first ? (
        <p className="text-center text-sm font-medium text-muted">
          {formatPeriod(period, first.start, first.end, locale)}
        </p>
      ) : null}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((summary) => (
          <li
            key={summary.rashi}
            className={cn("relative", summary.rashi === mine && "rounded-3xl ring-2 ring-accent ring-offset-2 ring-offset-bg")}
          >
            {summary.rashi === mine ? (
              <span className="absolute -top-3 right-4 z-10 inline-flex items-center gap-1 rounded-full bg-brand-gold px-2.5 py-0.5 text-xs font-semibold text-brand-indigo motion-safe:animate-rise">
                <Sparkle className="size-3 fill-current" aria-hidden />
                {labels.yourRashi}
              </span>
            ) : null}
            <RashifalCard summary={summary} period={period} names={names} labels={labels} locale={locale} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Find my rashi", then period tabs over the twelve rashi cards. */
export function RashifalHubView({ summaries, names, labels, formLabels, locale }: RashifalHubViewProps) {
  const [period, setPeriod] = useState<RashifalPeriod>("today");
  return (
    <div>
      <FindRashi names={names} labels={labels} formLabels={formLabels} locale={locale} />
      <div
        role="tablist"
        aria-label={labels.periodNav}
        className="mx-auto mt-10 flex w-fit flex-wrap justify-center gap-2 rounded-full border border-border bg-surface p-1.5"
      >
        {rashifalPeriods.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={period === option}
            onClick={() => setPeriod(option)}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-medium transition-colors",
              period === option ? "bg-primary text-on-primary" : "text-muted hover:text-fg",
            )}
          >
            {labels.periods[option]}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-6">
        <PeriodGrid
          key={period}
          period={period}
          initial={summaries[period]}
          names={names}
          labels={labels}
          locale={locale}
        />
      </div>
    </div>
  );
}
