import { BriefcaseBusiness, HeartPulse, Heart, Wallet, type LucideIcon } from "lucide-react";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { LifeArea, UiDictionary } from "@/types";

const ICONS: Record<LifeArea, LucideIcon> = {
  love: Heart,
  career: BriefcaseBusiness,
  health: HeartPulse,
  money: Wallet,
};
const AREAS: readonly LifeArea[] = ["love", "career", "health", "money"];

type AreaMetersProps = {
  scores: Record<LifeArea, number>;
  /** Optional line under each meter (full readings). */
  texts?: Record<LifeArea, string>;
  labels: UiDictionary["horoscope"];
  /** No boxes around each meter (cards, the home wheel). */
  compact?: boolean;
  /** Meters side by side (wide panels) or one per row (narrow cards). */
  columns?: 1 | 2;
  className?: string;
};

/** Love, career, health and money as five-step meters (scores 2–5). */
export function AreaMeters({ scores, texts, labels, compact, columns = 2, className }: AreaMetersProps) {
  return (
    <ul
      className={cn(
        "grid",
        compact ? "gap-x-6 gap-y-2" : "gap-3",
        columns === 2 && (compact ? "grid-cols-2" : "sm:grid-cols-2"),
        className,
      )}
    >
      {AREAS.map((area) => {
        const Icon = ICONS[area];
        const score = scores[area];
        return (
          <li key={area} className={cn(!compact && "rounded-2xl border border-border bg-surface p-4")}>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium text-fg">
                <Icon className="size-4 text-accent-ink" aria-hidden />
                {labels.areas[area]}
              </span>
              <span
                role="img"
                aria-label={fillTemplate(labels.score, { area: labels.areas[area], score })}
                className="flex gap-1"
              >
                {[1, 2, 3, 4, 5].map((step) => (
                  <span
                    key={step}
                    className={cn("h-1.5 w-4 rounded-full", step <= score ? "bg-brand-gold" : "bg-border")}
                  />
                ))}
              </span>
            </div>
            {texts ? <p className="mt-2 text-sm leading-relaxed text-muted">{texts[area]}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
