import { ArrowRight } from "lucide-react";
import { rashiSlugs } from "@/config/horoscope.config";
import { at } from "@/lib/utils/at";
import type { AstroNames, Locale, RashifalPeriod, RashifalSummary, UiDictionary } from "@/types";
import { LocalizedLink } from "../../LocalizedLink";
import { RashiGlyph } from "../RashiGlyph";
import { AreaMeters } from "./AreaMeters";

type RashifalCardProps = {
  summary: RashifalSummary;
  period: RashifalPeriod;
  names: AstroNames;
  labels: UiDictionary["horoscope"];
  locale: Locale;
};

/** One rashi's reading in a grid: glyph, name, opening lines, meters and a link to the full reading. */
export function RashifalCard({ summary, period, names, labels, locale }: RashifalCardProps) {
  const rashi = at(names.rashis, summary.rashi);
  return (
    <LocalizedLink
      href={`/horoscope/${period}/${at(rashiSlugs, summary.rashi)}/`}
      locale={locale}
      className="group flex h-full flex-col rounded-3xl border border-border bg-surface p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent-ink/50"
    >
      <span className="flex items-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-subtle text-accent-ink ring-1 ring-border transition-transform duration-500 group-hover:rotate-[20deg]">
          <RashiGlyph rashi={summary.rashi} className="size-6" />
        </span>
        <span>
          <span className="block font-display text-xl font-semibold text-fg">{rashi.name}</span>
          <span className="block text-xs text-muted">{rashi.western}</span>
        </span>
      </span>
      <span className="mt-4 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{summary.lead}</span>
      <AreaMeters scores={summary.scores} labels={labels} compact columns={1} className="mt-4" />
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink">
        {labels.readMore}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </LocalizedLink>
  );
}
