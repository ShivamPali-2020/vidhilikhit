"use client";

import { CalendarRange, ChevronDown, RotateCw } from "lucide-react";
import { useState } from "react";
import { PERIODS, type PeriodKey } from "@/lib/insights/periods";
import { cn } from "@/lib/utils/cn";
import { useDashboard } from "../../DashboardShell";
import { Sheet } from "../../ui/Sheet";
import { ChoiceChips } from "../../ui/controls";

type Dates = { from: string; to: string };

const dateInput =
  "h-10 rounded-xl border border-border bg-bg px-3 text-sm text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40";
const iconButton =
  "grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60";

function CustomDates({ custom, today, onDate }: { custom: Dates; today: string; onDate: (which: "from" | "to", value: string) => void }) {
  const { content } = useDashboard();
  const w = content.insights;
  return (
    <div className="flex flex-wrap items-end gap-3">
      {(["from", "to"] as const).map((which) => (
        <label key={which} className="flex flex-col gap-1 text-xs font-medium text-muted">
          {w[which]}
          <input type="date" value={custom[which]} max={today} onChange={(event) => onDate(which, event.target.value)} className={dateInput} />
        </label>
      ))}
    </div>
  );
}

/**
 * The period, stuck under the header while the page scrolls: the periods as
 * chips on computers; on phones one "This month ▾" button that opens a sheet
 * with the periods and custom dates. What it's compared with sits beside it,
 * and ⟳ asks for every number again.
 */
export function PeriodBar({
  period,
  custom,
  today,
  busy,
  onPeriod,
  onDate,
  onRefresh,
}: {
  period: PeriodKey;
  custom: Dates;
  today: string;
  busy: boolean;
  onPeriod: (period: PeriodKey) => void;
  onDate: (which: "from" | "to", value: string) => void;
  onRefresh: () => void;
}) {
  const { content } = useDashboard();
  const w = content.insights;
  const [open, setOpen] = useState(false);
  const choices = PERIODS.map((value) => ({ value, label: w.periods[value] }));
  const refresh = (
    <button type="button" onClick={onRefresh} disabled={busy} aria-label={w.command.refresh} title={w.command.refresh} className={iconButton}>
      <RotateCw className={cn("size-4", busy && "motion-safe:animate-spin")} aria-hidden />
    </button>
  );
  return (
    <div className="sticky top-[4.25rem] z-20 rounded-3xl border border-border/85 bg-surface/90 p-2 shadow-[0_12px_30px_-22px_rgb(var(--c-fg)/0.45)] backdrop-blur lg:top-4">
      <div className="flex items-center gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex h-10 min-w-0 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <CalendarRange className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{w.periods[period]}</span>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">{w.compare[period]}</p>
        {refresh}
      </div>

      <div className="hidden space-y-2 sm:block">
        <div className="flex items-center gap-3">
          <ChoiceChips label={w.period} value={period} onChange={onPeriod} choices={choices} className="min-w-0 flex-1 flex-nowrap overflow-x-auto p-0.5 [&>label]:shrink-0" />
          <p className="hidden shrink-0 text-xs text-muted xl:block">{w.compare[period]}</p>
          {refresh}
        </div>
        {period === "custom" ? (
          <div className="px-2 pb-1">
            <CustomDates custom={custom} today={today} onDate={onDate} />
          </div>
        ) : null}
        <p className="px-2 text-xs text-muted xl:hidden">{w.compare[period]}</p>
      </div>

      {open ? (
        <Sheet title={w.command.periodSheet} closeLabel={w.kit.close} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <ChoiceChips
              label={w.period}
              value={period}
              onChange={(next) => {
                onPeriod(next);
                if (next !== "custom") setOpen(false);
              }}
              choices={choices}
            />
            {period === "custom" ? <CustomDates custom={custom} today={today} onDate={onDate} /> : null}
            <p className="text-xs text-muted">{w.compare[period]}</p>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
