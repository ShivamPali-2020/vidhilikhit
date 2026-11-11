import { Crown } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * A client's plan as a badge, wherever the dashboard shows a client (the
 * Clients list, a client's page, a booking paid with a credit): gold, with a
 * crown, the plan's name. `compact` for table rows.
 */
export function PlanBadge({ name, compact = false, faded = false, className }: { name: string; compact?: boolean; faded?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1 rounded-full font-semibold",
        faded ? "bg-subtle text-muted ring-1 ring-border" : "bg-gradient-to-r from-brand-gold to-accent text-brand-indigo shadow-[0_4px_14px_-6px_rgb(var(--c-accent)/0.9)]",
        compact ? "px-1.5 py-px text-[10px]" : "px-2.5 py-0.5 text-xs",
        className,
      )}
    >
      <Crown className={compact ? "size-2.5 shrink-0" : "size-3.5 shrink-0"} aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  );
}
