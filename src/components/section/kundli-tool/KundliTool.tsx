"use client";

import { AskLink } from "@/components/common/astro/AskLink";
import { useRef } from "react";
import { BirthFields, completeBirth } from "@/components/common/astro/BirthFields";
import { useChartStyle } from "@/components/common/astro/ChartView";
import type { ToolLabels } from "@/components/common/astro/kundli-view";
import { NudgeCard } from "@/components/common/astro/NudgeCard";
import { ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { SavedDetailsBar } from "@/components/common/astro/SavedDetailsBar";
import { SaveKundliCard } from "@/components/common/astro/SaveKundliCard";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolCaution } from "@/components/common/astro/ToolCaution";
import { ToolBookCard } from "@/components/common/astro/ToolBookCard";
import { ToolFormCard } from "@/components/common/astro/ToolFormCard";
import { useBirthTool } from "@/components/common/astro/use-birth-tool";
import { isFeatureOn } from "@/config/features.config";
import { writeBirth } from "@/lib/astro/birth-link";
import { activePeriod } from "@/lib/astro/dasha";
import { deviceDateKey } from "@/lib/astro/time";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { fillTemplate, formatLongDate, formatMonthYearOf } from "@/lib/format";
import { askMessage, NUDGE_DELAY_MS } from "@/lib/nudges";
import type { AstroNames, KundliToolContent, Locale, ToolBooking } from "@/types";
import { KundliBand } from "./KundliBand";
import { KundliReport } from "./KundliReport";
import { KundliResults } from "./KundliResults";

type KundliToolProps = {
  content: KundliToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** The consultation the result card books (`toolBooking()`), or null for its plain link. */
  booking: ToolBooking | null;
};

/**
 * Free Janam Kundli: birth details in, full chart out - calculated in the
 * browser (the engine loads on first use). The details go into the URL hash
 * so the result can be shared, reopened, or arrive from the Quick Kundli card.
 * Its nudges (docs/sections/kundli-tool/SKILL.md → Nudges): "Ask Siddhesh"
 * under the running dasha, the card's heading about it, a returning
 * visitor's question line, and the corner card once they've read it.
 */
export function KundliTool({ content, names, labels, locale, booking }: KundliToolProps) {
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
  } = useBirthTool(labels.actions.error, "kundli");
  const [chartStyle, setChartStyle] = useChartStyle();
  const { printing, ref: reportRef, download, ask: pdfAsk, saved: pdfSaved } = usePdfDownload("kundli", labels.pdf);
  const bandRef = useRef<HTMLDivElement>(null);

  const title = (name: string) =>
    name.trim() ? fillTemplate(content.resultsTitle, { name: name.trim() }) : content.resultsTitleNoName;

  const ask = labels.ask;
  const savedBirth = completeBirth(draft);
  const welcome = savedBirth ? (
    <AskLink
      tool="kundli"
      label={ask.welcome}
      hint={ask.hint}
      message={askMessage(ask, fillTemplate(ask.welcomeMessage, { tool: ask.tools.kundli }), [savedBirth], locale)}
    />
  ) : null;

  // The running mahadasha: the nudge under it and the card's heading speak to it.
  const maha = result ? activePeriod(result.kundli.dasha, result.at) : undefined;
  const mahaName = maha ? names.grahas[maha.lord].name : "";
  const personName = result?.kundli.birth.name.trim() ?? "";
  const dashaMessage =
    result && maha
      ? askMessage(ask, fillTemplate(ask.kundli.message, { maha: mahaName, until: formatMonthYearOf(maha.end, locale) }), [result.kundli.birth], locale)
      : result
        ? askMessage(ask, fillTemplate(ask.welcomeMessage, { tool: ask.tools.kundli }), [result.kundli.birth], locale)
        : "";
  const dashaAsk =
    result && maha ? (
      <AskLink
        tool="kundli"
        tone="dark"
        label={ask.kundli.label}
        hint={ask.hint}
        message={dashaMessage}
      />
    ) : null;
  const cardTitle = !maha
    ? content.cta.title
    : personName
      ? fillTemplate(ask.kundli.card, { name: personName, maha: mahaName })
      : fillTemplate(ask.kundli.cardNoName, { maha: mahaName });

  const manglikHref = (() => {
    if (!result) return "/manglik-dosha/";
    const params = new URLSearchParams();
    writeBirth(params, result.kundli.birth);
    return `/manglik-dosha/#${params.toString()}`;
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
                download(`vidhilikhit-kundli-${fileSlug(result.kundli.birth.name)}.pdf`, title(result.kundli.birth.name))
              }
              onEdit={editDetails}
            />
          </div>
          {isFeatureOn("account") ? (
            // The focus-pulling save card, right under the chart. Keyed by the chart, so a new calculation shows it fresh.
            <SaveKundliCard
              key={`${result.kundli.birth.date}-${result.kundli.birth.time}-${result.kundli.birth.place.name}`}
              birth={result.kundli.birth}
              label={result.kundli.birth.name.trim() || formatLongDate(result.kundli.birth.date, locale)}
              labels={labels.save}
              book={{ label: content.cta.label, href: content.cta.href }}
              locale={locale}
            />
          ) : null}
          <div ref={bandRef}>
            <KundliBand kundli={result.kundli} names={names} labels={labels} locale={locale} ask={dashaAsk} now={result.at} />
          </div>
          <ToolCaution
            labels={labels.caution}
            locale={locale}
            action={{ label: content.cta.label, href: content.cta.href }}
          />
          <KundliResults
            kundli={result.kundli}
            content={content}
            names={names}
            labels={labels}
            locale={locale}
            chartStyle={chartStyle}
            onChartStyle={setChartStyle}
            manglikHref={manglikHref}
            now={result.at}
            card={
              <ToolBookCard
                title={cardTitle}
                text={content.cta.text}
                label={content.cta.label}
                href={content.cta.href}
                booking={booking}
                locale={locale}
              />
            }
          />
        </div>
      ) : null}

      <NudgeCard
        tool="kundli"
        title={cardTitle}
        text={ask.popup.kundli}
        message={dashaMessage}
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
          <KundliReport
            kundli={result.kundli}
            title={title(result.kundli.birth.name)}
            names={names}
            labels={labels}
            locale={locale}
            chartStyle={chartStyle}
            generatedOn={formatLongDate(deviceDateKey(result.at), locale)}
            now={result.at}
          />
        </ReportSheet>
      ) : null}
    </div>
  );
}
