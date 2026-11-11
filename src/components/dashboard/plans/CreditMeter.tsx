import { cn } from "@/lib/utils/cn";
import type { LineBalance } from "@/types";

/**
 * A line's credits as a meter: a track split into the credits given, filled
 * with what's used (solid) and what a request holds (striped), the rest left.
 * "{left} of {total} left" beside it.
 */
export function CreditMeter({ line, label, left, of }: { line: LineBalance; label: string; left: string; of: string }) {
  const total = Math.max(line.total, 1);
  const usedPct = Math.min(100, (line.used / total) * 100);
  const waitingPct = Math.min(100 - usedPct, (line.waiting / total) * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-medium text-fg">{label}</p>
        <p className="shrink-0 text-sm tabular-nums">
          <span className="font-semibold text-accent-ink">{line.left}</span> <span className="text-muted">{left}</span>
        </p>
      </div>
      <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-subtle" role="img" aria-label={of}>
        <span className="h-full bg-brand-indigo" style={{ width: `${usedPct}%` }} />
        <span className="h-full bg-accent/50 [background-image:repeating-linear-gradient(45deg,transparent,transparent_3px,rgb(var(--c-accent)/0.6)_3px,rgb(var(--c-accent)/0.6)_6px)]" style={{ width: `${waitingPct}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">{of}</p>
    </div>
  );
}

/** A dot row towards a target (credits left), filled for each one still there. */
export function CreditDots({ total, left, className }: { total: number; left: number; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)} aria-hidden>
      {Array.from({ length: Math.min(total, 20) }, (_, index) => (
        <span key={index} className={cn("size-2 rounded-full", index < left ? "bg-accent-ink" : "bg-border")} />
      ))}
    </span>
  );
}
