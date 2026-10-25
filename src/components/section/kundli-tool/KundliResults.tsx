"use client";

import { ArrowRight, Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ButtonLink } from "@/components/common/Button";
import { Chart, ChartStyleToggle, type ChartStyle } from "@/components/common/astro/ChartView";
import { DashaList } from "@/components/common/astro/DashaList";
import { FactList } from "@/components/common/astro/FactList";
import {
  attributeFacts,
  birthFacts,
  chartFor,
  keyFacts,
  planetRows,
  type ChartKind,
  type ToolLabels,
} from "@/components/common/astro/kundli-view";
import { ManglikCard } from "@/components/common/astro/ManglikCard";
import { PlanetTable } from "@/components/common/astro/PlanetTable";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Kundli, KundliToolContent, Locale } from "@/types";

type KundliResultsProps = {
  kundli: Kundli;
  content: KundliToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
  /** Link to the Manglik page with these birth details. */
  manglikHref: string;
  /** When the chart was calculated (marks the running dasha). */
  now: Date;
};

/** A titled block of the results. */
function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[2rem] border border-border bg-surface p-5 md:p-7", className)}>
      <h3 className="font-display text-2xl font-semibold text-fg">{title}</h3>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** The calculated Janam Kundli on screen. */
export function KundliResults({
  kundli,
  content,
  names,
  labels,
  locale,
  chartStyle,
  onChartStyle,
  manglikHref,
  now,
}: KundliResultsProps) {
  const [chart, setChart] = useState<ChartKind>("d1");
  const k = labels.kundli;

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keyFacts(kundli, names, labels).map((fact) => (
          <li key={fact.label} className="rounded-3xl border border-border bg-surface p-4 md:p-5">
            <p className="text-xs text-muted">{fact.label}</p>
            <p className="mt-2 flex items-center gap-2 font-display text-2xl font-semibold text-fg">
              {fact.rashi !== null ? <RashiGlyph rashi={fact.rashi} className="size-6 text-accent-ink" /> : null}
              {fact.value}
            </p>
            <p className="mt-1 text-sm text-muted">{fact.detail}</p>
          </li>
        ))}
      </ul>

      {kundli.moonNearBoundary ? (
        <p className="flex gap-3 rounded-2xl border border-accent-ink/30 bg-accent/10 p-4 text-sm text-fg">
          <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
          {k.boundary}
        </p>
      ) : null}

      <Block title={k.charts}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={k.charts} className="flex flex-wrap gap-2">
            {(["d1", "moon", "d9"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={chart === kind}
                onClick={() => setChart(kind)}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  chart === kind
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border text-muted hover:text-fg",
                )}
              >
                {{ d1: k.lagnaChart, moon: k.moonChart, d9: k.navamsaChart }[kind]}
              </button>
            ))}
          </div>
          <ChartStyleToggle value={chartStyle} onChange={onChartStyle} labels={k} />
        </div>
        <div role="tabpanel" className="mx-auto mt-6 max-w-md">
          <Chart style={chartStyle} {...chartFor(kundli, chart, names, labels)} className="w-full" />
        </div>
        <p className="mt-4 text-center text-xs text-muted">{k.node}</p>
      </Block>

      <Block title={k.planets}>
        <PlanetTable rows={planetRows(kundli, names, labels)} labels={k} />
      </Block>

      <div className="grid gap-6 lg:grid-cols-2">
        <Block title={k.basics}>
          <FactList facts={birthFacts(kundli, names, labels, locale)} />
        </Block>
        <Block title={k.attributes}>
          <FactList facts={attributeFacts(kundli, names, labels)} />
        </Block>
      </div>

      <Block title={k.dasha}>
        <p className="-mt-2 mb-4 text-sm text-muted">{k.dashaText}</p>
        <DashaList dasha={kundli.dasha} names={names} labels={k} locale={locale} now={now} />
      </Block>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <h3 className="sr-only">{labels.manglik.title}</h3>
          <ManglikCard
            result={kundli.manglik}
            labels={labels.manglik}
            names={names}
            heading={labels.manglik.title}
            className="h-full"
          />
          <LocalizedLink
            href={manglikHref}
            locale={locale}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
          >
            {content.manglikLink}
            <ArrowRight className="size-4" aria-hidden />
          </LocalizedLink>
        </div>
        <div className="rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory md:p-8">
          <h3 className="font-display text-2xl font-semibold">{content.cta.title}</h3>
          <p className="mt-3 text-brand-lavender">{content.cta.text}</p>
          <ButtonLink
            href={content.cta.href}
            locale={locale}
            className="mt-6 bg-brand-gold text-brand-indigo shadow-none"
          >
            {content.cta.label}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
