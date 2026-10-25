import { CircleAlert, CircleCheck, MoonStar, ShieldCheck, type LucideIcon } from "lucide-react";
import { fillTemplate } from "@/lib/format";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, ManglikResult, UiDictionary } from "@/types";

type ManglikCardProps = {
  result: ManglikResult;
  labels: UiDictionary["tools"]["manglik"];
  names: AstroNames;
  /** Heading above the verdict (e.g. the person's name in Kundli Milan). */
  heading?: string;
  /** Show the houses and cancellation reasons (the full Manglik page). */
  detailed?: boolean;
  /** One house card per row whatever the screen width (narrow PDF column). */
  stacked?: boolean;
  /** Leave out the verdict, summary and Moon note (the Manglik tool shows those in its band). */
  hideVerdict?: boolean;
  className?: string;
};

export const TONE: Record<ManglikResult["level"], string> = {
  none: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  cancelled: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  mild: "bg-accent/15 text-accent-ink",
  strong: "bg-red-600/10 text-red-800 dark:text-red-300",
};

/** House cards per row on wider screens, by how many points the rule counts from. */
const COLUMNS: Record<number, string> = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" };

/**
 * When the rule doesn't count from the Moon but counting from it would give
 * the other answer, a line saying so: many apps and quick matching reports
 * count from the Moon sign, and this is the usual reason their verdict differs.
 */
export const moonNote = (
  result: ManglikResult,
  labels: ManglikCardProps["labels"],
  names: AstroNames,
): string | null => {
  if (result.rule.from.includes("moon")) return null;
  const manglik = result.level === "strong" || result.level === "mild";
  const fromMoon = result.rule.houses.includes(result.houses.moon);
  if (fromMoon === manglik) return null;
  return fillTemplate(fromMoon ? labels.moonNote.manglik : labels.moonNote.notManglik, {
    ordinal: at(names.ordinals, result.houses.moon - 1),
  });
};

/** Manglik verdict with a short explanation, and optionally the houses and cancellations behind it. */
/** The icon for each Manglik verdict. */
export const VERDICT_ICONS: Record<ManglikResult["level"], LucideIcon> = {
  none: CircleCheck,
  cancelled: ShieldCheck,
  mild: CircleAlert,
  strong: CircleAlert,
};

export function ManglikCard({ result, labels, names, heading, detailed, stacked, hideVerdict, className }: ManglikCardProps) {
  const Icon = VERDICT_ICONS[result.level];
  const moon = moonNote(result, labels, names);
  return (
    <div className={cn("rounded-3xl border border-border bg-surface p-6", className)}>
      {heading ? <p className="text-sm font-medium text-muted">{heading}</p> : null}
      {hideVerdict ? null : (
        <>
          <p
            className={cn(
              "mt-2 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold",
              TONE[result.level],
            )}
          >
            <Icon className="size-4" aria-hidden />
            {labels.levels[result.level]}
          </p>
          <p className="mt-3 text-pretty leading-relaxed text-muted">{labels.summaries[result.level]}</p>
          {moon ? (
            <p className="mt-3 flex gap-2 rounded-xl bg-subtle px-3 py-2.5 text-xs leading-relaxed text-muted">
              <MoonStar className="mt-0.5 size-3.5 shrink-0 text-accent-ink" aria-hidden />
              {moon}
            </p>
          ) : null}
        </>
      )}
      {detailed ? (
        <>
          <ul className={cn("grid gap-2", !hideVerdict && "mt-5", !stacked && COLUMNS[result.rule.from.length])}>
            {result.rule.from.map((point) => {
              const manglik = result.from.includes(point);
              return (
                <li
                  key={point}
                  className={cn(
                    "rounded-2xl border p-4",
                    manglik ? "border-accent-ink/40 bg-accent/10" : "border-border",
                  )}
                >
                  <p className="text-xs text-muted">{labels.from[point]}</p>
                  <p className="mt-1 font-semibold text-fg">
                    {fillTemplate(labels.house, { ordinal: at(names.ordinals, result.houses[point] - 1) })}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{manglik ? labels.yes : labels.no}</p>
                </li>
              );
            })}
          </ul>
          {result.cancellations.length > 0 ? (
            <div className="mt-5">
              <p className="text-sm font-semibold text-fg">{labels.reasonsTitle}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                {result.cancellations.map((reason) => (
                  <li key={reason}>{labels.reasons[reason]}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="mt-5 text-xs text-muted">{labels.note}</p>
        </>
      ) : null}
    </div>
  );
}
