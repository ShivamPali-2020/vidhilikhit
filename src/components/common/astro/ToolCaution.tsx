import { ArrowRight, Info } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { Locale, UiDictionary } from "@/types";
import { LocalizedLink } from "../LocalizedLink";

type ToolCautionProps = {
  labels: UiDictionary["tools"]["caution"];
  locale: Locale;
  /** Optional link to the matching consultation. */
  action?: { label: string; href: string };
  className?: string;
};

/**
 * Notice at the top of every tool result: the result is calculated by
 * software, apps and traditions differ, and an astrologer should confirm it
 * before any decision.
 */
export function ToolCaution({ labels, locale, action, className }: ToolCautionProps) {
  return (
    <aside
      role="note"
      className={cn("flex gap-3 rounded-2xl border border-accent-ink/30 bg-accent/10 p-4 text-sm md:p-5", className)}
    >
      <Info className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
      <div>
        <p className="font-semibold text-fg">{labels.title}</p>
        <p className="mt-1 text-pretty leading-relaxed text-muted">{labels.text}</p>
        {action ? (
          <LocalizedLink
            href={action.href}
            locale={locale}
            className="mt-2 inline-flex items-center gap-1 font-medium text-accent-ink hover:underline"
          >
            {action.label}
            <ArrowRight className="size-3.5" aria-hidden />
          </LocalizedLink>
        ) : null}
      </div>
    </aside>
  );
}
