"use client";

import { Check, Layers, Minus, Plus, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Button } from "@/components/common/Button";
import { PLAN_LIMITS, totalCredits } from "@/lib/subscriptions/plans";
import { fillTemplate, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { PlanLine } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import type { PlanService } from "./PlanEditor";

/** The next free line id ("l1", "l2", …). */
const lineId = (lines: readonly PlanLine[]) => {
  for (let n = lines.length + 1; ; n += 1) if (!lines.some((line) => line.id === `l${n}`)) return `l${n}`;
};

/**
 * The lines of a plan or a credit pack: each one consultation, or a pool
 * shared by several ("any 3 of Career, Prasna, Vastu"), with its credits
 * (a stepper), its worth at today's prices, and the total. Shared by the
 * plan editor and Give credits.
 */
export function PlanLinesEditor({
  lines,
  onChange,
  services,
  prices,
  labels,
}: {
  lines: readonly PlanLine[];
  onChange: (lines: PlanLine[]) => void;
  services: readonly PlanService[];
  /** Today's prices in paise, by slug. */
  prices: ReadonlyMap<string, number>;
  labels: DashboardContent["plan"]["lines"];
}) {
  const count = totalCredits(lines);
  const setLine = (id: string, change: Partial<PlanLine>) => onChange(lines.map((line) => (line.id === id ? { ...line, ...change } : line)));
  const toggleService = (line: PlanLine, slug: string) =>
    setLine(line.id, { services: line.services.includes(slug) ? line.services.filter((item) => item !== slug) : [...line.services, slug].slice(0, PLAN_LIMITS.maxServicesPerLine) });

  return (
    <>
      <ul className="space-y-3">
        <AnimatePresence initial={false}>
          {lines.map((line) => {
            const linePrices = line.services.map((slug) => prices.get(slug)).filter((price): price is number => typeof price === "number");
            const lineWorth = linePrices.length > 0 ? Math.min(...linePrices) * line.credits : null;
            return (
              <m.li key={line.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-border bg-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", line.services.length > 1 ? "bg-brand-indigo text-brand-gold" : "bg-subtle text-muted")}>
                    {line.services.length > 1 ? <Layers className="size-3.5" aria-hidden /> : null}
                    {line.services.length > 1 ? labels.pool : labels.single}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">{labels.credits}</span>
                    <div className="inline-flex items-center rounded-full border border-border bg-surface">
                      <button
                        type="button"
                        aria-label={`${labels.credits} −1`}
                        disabled={line.credits <= 1}
                        onClick={() => setLine(line.id, { credits: line.credits - 1 })}
                        className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30"
                      >
                        <Minus className="size-4" aria-hidden />
                      </button>
                      <span className="w-8 text-center font-display text-lg font-semibold tabular-nums text-fg">{line.credits}</span>
                      <button
                        type="button"
                        aria-label={`${labels.credits} +1`}
                        disabled={line.credits >= PLAN_LIMITS.maxCredits}
                        onClick={() => setLine(line.id, { credits: line.credits + 1 })}
                        className="grid size-9 place-items-center rounded-full text-fg disabled:opacity-30"
                      >
                        <Plus className="size-4" aria-hidden />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={labels.remove}
                      title={labels.remove}
                      onClick={() => onChange(lines.filter((item) => item.id !== line.id))}
                      className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm font-medium text-fg">{labels.pick}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {services.map((service) => {
                    const on = line.services.includes(service.slug);
                    return (
                      <button
                        key={service.slug}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleService(line, service.slug)}
                        className={cn(
                          "inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          on ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg hover:border-accent-ink/50",
                        )}
                      >
                        {on ? <Check className="size-3.5 shrink-0" aria-hidden /> : service.combo ? <Layers className="size-3.5 shrink-0 text-accent-ink" aria-hidden /> : null}
                        <span className="truncate">{service.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-muted">
                  {line.services.length === 0 ? <span className="text-rose-700 dark:text-rose-300">{labels.pickOne}</span> : lineWorth !== null ? fillTemplate(labels.worthLine, { worth: formatPaise(lineWorth, "en") }) : null}
                </p>
              </m.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" disabled={lines.length >= PLAN_LIMITS.maxLines} onClick={() => onChange([...lines, { id: lineId(lines), services: [], credits: 1 }])}>
          <Plus className="size-4" aria-hidden />
          {labels.add}
        </Button>
        {count > 0 ? <span className="text-sm font-semibold text-fg">{fillTemplate(labels.total, { count })}</span> : null}
      </div>
    </>
  );
}
