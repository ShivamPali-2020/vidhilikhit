import { luckyColorSwatches } from "@/config/horoscope.config";
import { cn } from "@/lib/utils/cn";
import type { LuckyColor, UiDictionary } from "@/types";

type LuckyChipsProps = {
  color: LuckyColor;
  number: number;
  labels: UiDictionary["horoscope"];
  className?: string;
};

/** Lucky colour (with a swatch) and lucky number. */
export function LuckyChips({ color, number, labels, className }: LuckyChipsProps) {
  return (
    <dl className={cn("flex flex-wrap gap-2 text-sm", className)}>
      <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5">
        <dt className="text-muted">{labels.luckyColor}</dt>
        <dd className="flex items-center gap-1.5 font-medium text-fg">
          <span
            aria-hidden
            className="size-3.5 rounded-full ring-1 ring-border"
            style={{ backgroundColor: luckyColorSwatches[color] }}
          />
          {labels.colors[color]}
        </dd>
      </div>
      <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5">
        <dt className="text-muted">{labels.luckyNumber}</dt>
        <dd className="font-semibold tabular-nums text-fg">{number}</dd>
      </div>
    </dl>
  );
}
