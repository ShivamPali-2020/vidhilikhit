"use client";

import { ChevronDown } from "lucide-react";
import { activePeriod } from "@/lib/astro/dasha";
import { fillTemplate, formatMonthYearOf } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Locale, MahaDasha, UiDictionary } from "@/types";
import { GRAHA_DOTS } from "./graha-colours";

type DashaListProps = {
  dasha: MahaDasha[];
  names: AstroNames;
  labels: UiDictionary["tools"]["kundli"];
  locale: Locale;
  /** "Now", for highlighting the running periods. */
  now: Date;
};

/**
 * The nine mahadashas as an accordion; the running one starts open with its
 * running antardasha highlighted. Native `<details>`, so it works by keyboard.
 */
export function DashaList({ dasha, names, labels, locale, now }: DashaListProps) {
  const current = activePeriod(dasha, now);
  const period = (start: string, end: string) =>
    fillTemplate(labels.period, { from: formatMonthYearOf(start, locale), to: formatMonthYearOf(end, locale) });

  return (
    <ol className="space-y-2">
      {dasha.map((maha) => {
        const running = maha === current;
        const currentAntar = running ? activePeriod(maha.antardashas, now) : undefined;
        return (
          <li key={maha.start}>
            <details
              open={running}
              className="group rounded-2xl border border-border bg-surface open:border-accent-ink/40"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden className={cn("size-3 shrink-0 rounded-full", GRAHA_DOTS[maha.lord])} />
                  <span>
                    <span className="font-semibold text-fg">{names.grahas[maha.lord].name}</span>{" "}
                    <span className="text-sm text-muted">{period(maha.start, maha.end)}</span>
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {running ? (
                    <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent-ink">
                      {labels.current}
                    </span>
                  ) : null}
                  <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden />
                </span>
              </summary>
              <ul className="grid gap-1 px-4 pb-4 sm:grid-cols-3">
                {maha.antardashas.map((antar) => (
                  <li
                    key={antar.start}
                    className={cn(
                      "rounded-xl px-3 py-2 text-sm",
                      antar === currentAntar ? "bg-accent/15 font-semibold text-fg" : "text-muted",
                    )}
                  >
                    <span className="flex items-center gap-2 text-fg">
                      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", GRAHA_DOTS[antar.lord])} />
                      {names.grahas[antar.lord].name}
                    </span>
                    <span className="text-xs">{period(antar.start, antar.end)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
