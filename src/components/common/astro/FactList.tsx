import { cn } from "@/lib/utils/cn";

type Fact = { label: string; value: string };

type FactListProps = { facts: Fact[]; className?: string; columns?: 1 | 2 };

/** Label/value pairs as a definition list (birth details, attributes…). */
export function FactList({ facts, className, columns = 1 }: FactListProps) {
  return (
    <dl className={cn("grid gap-x-6", columns === 2 && "sm:grid-cols-2", className)}>
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="flex items-baseline justify-between gap-4 border-b border-border/70 py-2.5 text-sm"
        >
          <dt className="text-muted">{fact.label}</dt>
          <dd className="text-right font-medium text-fg">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
