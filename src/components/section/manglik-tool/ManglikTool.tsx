"use client";

import { ArrowRight } from "lucide-react";
import { BirthFields } from "@/components/common/astro/BirthFields";
import { Chart, ChartStyleToggle, useChartStyle } from "@/components/common/astro/ChartView";
import { chartFor, type ToolLabels } from "@/components/common/astro/kundli-view";
import { ManglikCard } from "@/components/common/astro/ManglikCard";
import { ReportPage, ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolCaution } from "@/components/common/astro/ToolCaution";
import { ToolFormCard } from "@/components/common/astro/ToolFormCard";
import { useBirthTool } from "@/components/common/astro/use-birth-tool";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { writeBirth } from "@/lib/astro/birth-link";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { reportPalette } from "@/lib/pdf/report-theme";
import { fillTemplate, formatClockTime, formatLongDate } from "@/lib/format";
import type { AstroNames, Locale, ManglikToolContent } from "@/types";

type ManglikToolProps = {
  content: ManglikToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
};

/**
 * Manglik check: is Mars in a Manglik house (rule in `astro.config.ts`,
 * by default the 1st, 4th, 7th, 8th or 12th from the ascendant), and does a
 * traditional rule cancel it.
 */
export function ManglikTool({ content, names, labels, locale }: ManglikToolProps) {
  const { draft, setDraft, result, busy, error, showErrors, submit, editDetails, formRef, resultsRef } = useBirthTool(
    labels.actions.error,
  );
  const [chartStyle, setChartStyle] = useChartStyle();
  const { printing, ref: reportRef, download } = usePdfDownload();

  const title = (name: string) =>
    name.trim() ? fillTemplate(content.resultsTitle, { name: name.trim() }) : content.resultsTitleNoName;

  const kundliHref = (() => {
    if (!result) return "/kundli/";
    const params = new URLSearchParams();
    writeBirth(params, result.kundli.birth);
    return `/kundli/#${params.toString()}`;
  })();

  return (
    <div className="space-y-10">
      <ToolFormCard
        ref={formRef}
        content={content.form}
        onSubmit={submit}
        busy={busy}
        busyLabel={labels.actions.calculating}
        error={error}
        className="mx-auto max-w-3xl"
      >
        <BirthFields value={draft} onChange={setDraft} labels={labels.form} locale={locale} showErrors={showErrors} />
      </ToolFormCard>

      {result ? (
        <div ref={resultsRef} className="scroll-mt-24 space-y-6" aria-live="polite">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-semibold text-fg md:text-4xl">
                {title(result.kundli.birth.name)}
              </h2>
              <p className="mt-2 text-muted">
                {formatLongDate(result.kundli.birth.date, locale)} · {formatClockTime(result.kundli.birth.time, labels.form.picker)} ·{" "}
                {result.kundli.birth.place.name}
              </p>
            </div>
            <ToolActions
              labels={labels.actions}
              shareTitle={title(result.kundli.birth.name)}
              onDownload={() => download(`manglik-${fileSlug(result.kundli.birth.name)}.pdf`)}
              onEdit={editDetails}
            />
          </div>
          <ToolCaution
            labels={labels.caution}
            locale={locale}
            action={{ label: content.cta.label, href: content.cta.href }}
          />

          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <ManglikCard result={result.kundli.manglik} labels={labels.manglik} names={names} detailed />
            <div className="rounded-[2rem] border border-border bg-surface p-5 md:p-7">
              <div className="flex justify-end">
                <ChartStyleToggle value={chartStyle} onChange={setChartStyle} labels={labels.kundli} />
              </div>
              <Chart
                style={chartStyle}
                {...chartFor(result.kundli, "d1", names, labels)}
                className="mx-auto mt-4 w-full max-w-sm"
              />
              <LocalizedLink
                href={kundliHref}
                locale={locale}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
              >
                {content.kundliLink}
                <ArrowRight className="size-4" aria-hidden />
              </LocalizedLink>
            </div>
          </div>

          <div className="rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory md:flex md:items-center md:justify-between md:gap-8 md:p-8">
            <div>
              <h3 className="font-display text-2xl font-semibold">{content.cta.title}</h3>
              <p className="mt-2 text-brand-lavender">{content.cta.text}</p>
            </div>
            <ButtonLink
              href={content.cta.href}
              locale={locale}
              className="mt-6 shrink-0 bg-brand-gold text-brand-indigo shadow-none md:mt-0"
            >
              {content.cta.label}
            </ButtonLink>
          </div>
        </div>
      ) : null}

      {printing && result ? (
        <ReportSheet ref={reportRef} lang={locale}>
          <ReportPage
            title={title(result.kundli.birth.name)}
            subtitle={`${result.kundli.birth.date} · ${formatClockTime(result.kundli.birth.time, labels.form.picker)} · ${result.kundli.birth.place.name}`}
            page={1}
            pages={1}
            generatedOn={formatLongDate(result.at.toISOString().slice(0, 10), locale)}
            labels={labels.pdf}
          >
            <div className="grid grid-cols-[1fr_300px] gap-8">
              <ManglikCard
                result={result.kundli.manglik}
                labels={labels.manglik}
                names={names}
                detailed
                stacked
                className="p-5"
              />
              <figure>
                <Chart
                  style={chartStyle}
                  {...chartFor(result.kundli, "d1", names, labels)}
                  palette={reportPalette}
                  className="w-full"
                />
                <figcaption className="mt-2 text-center text-sm font-semibold text-fg">
                  {labels.kundli.lagnaChart}
                </figcaption>
              </figure>
            </div>
          </ReportPage>
        </ReportSheet>
      ) : null}
    </div>
  );
}
