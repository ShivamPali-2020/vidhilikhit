"use client";

import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { AskLink } from "@/components/common/astro/AskLink";
import { BirthFields, completeBirth } from "@/components/common/astro/BirthFields";
import { Chart, ChartStyleToggle, useChartStyle } from "@/components/common/astro/ChartView";
import { birthSummary, chartFor, type ToolLabels } from "@/components/common/astro/kundli-view";
import { ManglikCard } from "@/components/common/astro/ManglikCard";
import { NudgeCard } from "@/components/common/astro/NudgeCard";
import { ReportPage, ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { SavedDetailsBar } from "@/components/common/astro/SavedDetailsBar";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolCaution } from "@/components/common/astro/ToolCaution";
import { ToolBookCard } from "@/components/common/astro/ToolBookCard";
import { ToolFormCard } from "@/components/common/astro/ToolFormCard";
import { useBirthTool } from "@/components/common/astro/use-birth-tool";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { writeBirth } from "@/lib/astro/birth-link";
import { deviceDateKey } from "@/lib/astro/time";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { reportPalette } from "@/lib/pdf/report-theme";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { askMessage, NUDGE_DELAY_MS } from "@/lib/nudges";
import type { AstroNames, Locale, ManglikToolContent, ToolBooking } from "@/types";
import { ManglikBand } from "./ManglikBand";

type ManglikToolProps = {
  content: ManglikToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** The consultation the result card books (`toolBooking()`), or null for its plain link. */
  booking: ToolBooking | null;
};

/**
 * Manglik check: is Mars in a Manglik house (rule in `astro.config.ts`,
 * by default the 1st, 4th, 7th, 8th or 12th from the ascendant), and does a
 * traditional rule cancel it. Its nudges (docs/sections/kundli-tool/SKILL.md →
 * Nudges): "Ask Siddhesh" under a Manglik verdict, the card's heading about
 * it, a returning visitor's question line, and the corner card once they've
 * read it.
 */
export function ManglikTool({ content, names, labels, locale, booking }: ManglikToolProps) {
  const {
    draft,
    setDraft,
    result,
    busy,
    error,
    showErrors,
    submit,
    editDetails,
    clearDetails,
    restored,
    hasDetails,
    formRef,
    resultsRef,
  } = useBirthTool(labels.actions.error, "manglik");
  const [chartStyle, setChartStyle] = useChartStyle();
  const { printing, ref: reportRef, download, ask: pdfAsk, saved: pdfSaved } = usePdfDownload("manglik", labels.pdf);
  const bandRef = useRef<HTMLDivElement>(null);

  const title = (name: string) =>
    name.trim() ? fillTemplate(content.resultsTitle, { name: name.trim() }) : content.resultsTitleNoName;

  const ask = labels.ask;
  const savedBirth = completeBirth(draft);
  const welcome = savedBirth ? (
    <AskLink
      tool="manglik"
      label={ask.welcome}
      hint={ask.hint}
      message={askMessage(ask, fillTemplate(ask.welcomeMessage, { tool: ask.tools.manglik }), [savedBirth], locale)}
    />
  ) : null;

  // Mars in a Manglik house (cancelled or not): the nudge under the verdict and the card's heading speak to it.
  const level = result?.kundli.manglik.level ?? "none";
  const inHouse = level !== "none";
  const personName = result?.kundli.birth.name.trim() ?? "";
  const verdictMessage = result
    ? askMessage(
        ask,
        !inHouse ? fillTemplate(ask.welcomeMessage, { tool: ask.tools.manglik }) : level === "cancelled" ? ask.manglik.messageCancelled : ask.manglik.message,
        [result.kundli.birth],
        locale,
      )
    : "";
  const verdictAsk =
    result && inHouse ? (
      <AskLink
        tool="manglik"
        tone="dark"
        label={level === "cancelled" ? ask.manglik.labelCancelled : ask.manglik.label}
        hint={ask.hint}
        message={verdictMessage}
      />
    ) : null;
  const cardTitle = !inHouse ? content.cta.title : personName ? fillTemplate(ask.manglik.card, { name: personName }) : ask.manglik.cardNoName;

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
        {hasDetails ? (
          <SavedDetailsBar restored={restored} labels={labels.saved} onClear={clearDetails} ask={welcome} className="mb-6" />
        ) : null}
        <BirthFields value={draft} onChange={setDraft} labels={labels.form} locale={locale} showErrors={showErrors} />
      </ToolFormCard>

      {result ? (
        <div ref={resultsRef} className="scroll-mt-24 space-y-6" aria-live="polite">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <h2 className="break-words font-display text-3xl font-semibold text-fg md:text-4xl">
              {title(result.kundli.birth.name)}
            </h2>
            <ToolActions
              labels={labels.actions}
              shareTitle={title(result.kundli.birth.name)}
              onDownload={() =>
                download(`vidhilikhit-manglik-${fileSlug(result.kundli.birth.name)}.pdf`, title(result.kundli.birth.name))
              }
              onEdit={editDetails}
            />
          </div>
          <div ref={bandRef}>
            <ManglikBand kundli={result.kundli} names={names} labels={labels} locale={locale} ask={verdictAsk} />
          </div>
          <ToolCaution
            labels={labels.caution}
            locale={locale}
            action={{ label: content.cta.label, href: content.cta.href }}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            {/* The verdict is in the band; this card shows how it was reached (houses, cancellations). */}
            <ManglikCard result={result.kundli.manglik} labels={labels.manglik} names={names} detailed hideVerdict />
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

          <ToolBookCard
            title={cardTitle}
            text={content.cta.text}
            label={content.cta.label}
            href={content.cta.href}
            booking={booking}
            locale={locale}
            layout="wide"
          />
        </div>
      ) : null}

      <NudgeCard
        tool="manglik"
        title={cardTitle}
        text={ask.popup.manglik}
        message={verdictMessage}
        booking={booking}
        href={content.cta.href}
        labels={ask.popup}
        locale={locale}
        armed={result !== null}
        watch={bandRef}
        delayMs={NUDGE_DELAY_MS}
        pdfSaved={pdfSaved}
      />

      {printing && result ? (
        <ReportSheet ref={reportRef} lang={locale} ask={pdfAsk}>
          <ReportPage
            title={title(result.kundli.birth.name)}
            details={birthSummary(result.kundli.birth, labels, locale)}
            page={1}
            pages={1}
            generatedOn={formatLongDate(deviceDateKey(result.at), locale)}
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
