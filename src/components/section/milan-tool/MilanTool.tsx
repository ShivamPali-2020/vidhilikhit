"use client";

import { Info } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { BirthFields, completeBirth, emptyBirth, type BirthDraft } from "@/components/common/astro/BirthFields";
import type { ToolLabels } from "@/components/common/astro/kundli-view";
import { ManglikCard } from "@/components/common/astro/ManglikCard";
import { ReportPage, ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolCaution } from "@/components/common/astro/ToolCaution";
import { ToolFormCard } from "@/components/common/astro/ToolFormCard";
import { scrollBehavior } from "@/components/common/astro/use-birth-tool";
import { ButtonLink } from "@/components/common/Button";
import { hashParams, readBirth, replaceHash, writeBirth } from "@/lib/astro/birth-link";
import { grahaOf, signLord } from "@/lib/astro/zodiac";
import { fillTemplate, formatClockTime, formatLongDate } from "@/lib/format";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, BirthDetails, KootaId, Kundli, Locale, MilanResult, MilanToolContent } from "@/types";
import { ScoreRing } from "./ScoreRing";

type MilanToolProps = {
  content: MilanToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
};

type Match = { boy: Kundli; girl: Kundli; milan: MilanResult; at: Date };

/** Hash prefixes for the two people. */
const PREFIX = { boy: "b", girl: "g" } as const;

const isManglik = (kundli: Kundli) => kundli.manglik.level === "strong" || kundli.manglik.level === "mild";

/** What each koota compares, for one person (shown beside the points). */
const kootaValue = (id: KootaId, kundli: Kundli, names: AstroNames): string => {
  const moon = grahaOf(kundli.planets, "moon");
  const { attributes } = kundli;
  switch (id) {
    case "varna":
      return at(names.varnas, attributes.varna);
    case "vashya":
      return at(names.vashyas, attributes.vashya);
    case "tara":
      return at(names.nakshatras, moon.nakshatra.index);
    case "yoni":
      return at(names.yonis, attributes.yoni);
    case "maitri":
      return names.grahas[signLord(moon.rashi)].name;
    case "gana":
      return at(names.ganas, attributes.gana);
    case "bhakoot":
      return at(names.rashis, moon.rashi).name;
    case "nadi":
      return at(names.nadis, attributes.nadi);
  }
};

/**
 * Kundli Milan: Ashtakoota guna matching out of 36 plus a Manglik check for
 * both partners. Calculated in the browser; shareable through the URL hash.
 */
export function MilanTool({ content, names, labels, locale }: MilanToolProps) {
  const [boy, setBoy] = useState<BirthDraft>(emptyBirth);
  const [girl, setGirl] = useState<BirthDraft>(emptyBirth);
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { printing, ref: reportRef, download } = usePdfDownload();

  const calculate = async (boyBirth: BirthDetails, girlBirth: BirthDetails) => {
    setBusy(true);
    setError(null);
    try {
      const [{ calculateKundli }, { ashtakoota }] = await Promise.all([
        import("@/lib/astro/kundli"),
        import("@/lib/astro/milan"),
      ]);
      const boyChart = calculateKundli(boyBirth);
      const girlChart = calculateKundli(girlBirth);
      const milan = ashtakoota(
        { moonLongitude: grahaOf(boyChart.planets, "moon").longitude, manglik: isManglik(boyChart) },
        { moonLongitude: grahaOf(girlChart.planets, "moon").longitude, manglik: isManglik(girlChart) },
      );
      setMatch({ boy: boyChart, girl: girlChart, milan, at: new Date() });
      const params = new URLSearchParams();
      writeBirth(params, boyBirth, PREFIX.boy);
      writeBirth(params, girlBirth, PREFIX.girl);
      replaceHash(params);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }));
    } catch {
      setError(labels.actions.error);
    } finally {
      setBusy(false);
    }
  };

  const openFromLink = useEffectEvent(() => {
    const params = hashParams();
    const boyBirth = readBirth(params, PREFIX.boy);
    const girlBirth = readBirth(params, PREFIX.girl);
    if (!boyBirth || !girlBirth) return;
    setBoy(boyBirth);
    setGirl(girlBirth);
    void calculate(boyBirth, girlBirth);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => openFromLink());
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = () => {
    setShowErrors(true);
    const boyBirth = completeBirth(boy);
    const girlBirth = completeBirth(girl);
    if (boyBirth && girlBirth) void calculate(boyBirth, girlBirth);
  };

  const nameOf = (kundli: Kundli, fallback: string) => kundli.birth.name.trim() || fallback;
  const title = (result: Match) =>
    result.boy.birth.name.trim() && result.girl.birth.name.trim()
      ? fillTemplate(content.resultsTitle, { boy: result.boy.birth.name.trim(), girl: result.girl.birth.name.trim() })
      : content.resultsTitleNoName;

  const kootaTable = (result: Match, dense = false): ReactNode => {
    const cell = dense ? "px-3 py-1.5" : "px-4 py-3";
    return (
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <thead className="bg-subtle text-xs text-muted">
            <tr>
              <th scope="col" className={cell}>
                {labels.milan.koota}
              </th>
              <th scope="col" className={cell}>
                {nameOf(result.boy, labels.form.boy)}
              </th>
              <th scope="col" className={cell}>
                {nameOf(result.girl, labels.form.girl)}
              </th>
              <th scope="col" className={cn(cell, "text-right")}>
                {labels.milan.points}
              </th>
            </tr>
          </thead>
          <tbody>
            {result.milan.kootas.map((koota) => (
              <tr key={koota.id} className="border-t border-border/70 align-top">
                <th scope="row" className={cell}>
                  <span className="block font-semibold text-fg">{names.kootas[koota.id].name}</span>
                  <span className="block text-xs font-normal text-muted">{names.kootas[koota.id].meaning}</span>
                </th>
                <td className={cell}>{kootaValue(koota.id, result.boy, names)}</td>
                <td className={cell}>{kootaValue(koota.id, result.girl, names)}</td>
                <td className={cn(cell, "text-right")}>
                  <span className="font-semibold tabular-nums text-fg">
                    {koota.score}/{koota.max}
                  </span>
                  <span className="mt-1.5 block h-1.5 w-20 overflow-hidden rounded-full bg-border sm:ml-auto">
                    <span
                      className="block h-full rounded-full bg-brand-gold"
                      style={{ width: `${(koota.score / koota.max) * 100}%` }}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const notes = (result: Match): string[] =>
    [
      result.milan.manglikBalanced ? labels.milan.manglikBalanced : labels.milan.manglikUnbalanced,
      result.milan.nadiException ? labels.milan.nadiException : null,
      result.milan.bhakootException ? labels.milan.bhakootException : null,
    ].filter((note): note is string => note !== null);

  return (
    <div className="space-y-10">
      <ToolFormCard
        ref={formRef}
        content={content.form}
        onSubmit={submit}
        busy={busy}
        busyLabel={labels.actions.calculating}
        error={error}
        className="mx-auto max-w-5xl"
      >
        <div className="grid gap-8 lg:grid-cols-2">
          {(
            [
              ["boy", boy, setBoy],
              ["girl", girl, setGirl],
            ] as const
          ).map(([who, value, onChange]) => (
            <fieldset key={who} className="rounded-3xl border border-border p-5">
              <legend className="px-2 font-display text-xl font-semibold text-fg">{labels.form[who]}</legend>
              <BirthFields value={value} onChange={onChange} labels={labels.form} locale={locale} showErrors={showErrors} compact />
            </fieldset>
          ))}
        </div>
      </ToolFormCard>

      {match ? (
        <div ref={resultsRef} className="scroll-mt-24 space-y-6" aria-live="polite">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <h2 className="font-display text-3xl font-semibold text-fg md:text-4xl">{title(match)}</h2>
            <ToolActions
              labels={labels.actions}
              shareTitle={title(match)}
              onDownload={() =>
                download(`kundli-milan-${fileSlug(`${match.boy.birth.name} ${match.girl.birth.name}`)}.pdf`)
              }
              onEdit={() => formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })}
            />
          </div>
          <ToolCaution
            labels={labels.caution}
            locale={locale}
            action={{ label: content.cta.label, href: content.cta.href }}
          />

          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="flex flex-col items-center rounded-[2rem] border border-border bg-surface p-6 text-center md:p-8">
              <p className="text-sm font-medium text-muted">{labels.milan.score}</p>
              <ScoreRing
                score={match.milan.total}
                max={match.milan.max}
                caption={fillTemplate(labels.milan.outOf, { max: match.milan.max })}
                className="mt-4 w-44"
              />
              <p className="mt-5 font-display text-2xl font-semibold text-fg">
                {labels.milan.verdicts[match.milan.verdict]}
              </p>
              <p className="mt-2 text-pretty text-muted">{labels.milan.verdictTexts[match.milan.verdict]}</p>
            </div>
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-semibold text-fg">{labels.milan.table}</h3>
              {kootaTable(match)}
            </div>
          </div>

          <ul className="space-y-2">
            {notes(match).map((note) => (
              <li key={note} className="flex gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-fg">
                <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                {note}
              </li>
            ))}
          </ul>

          <div>
            <h3 className="font-display text-2xl font-semibold text-fg">{labels.milan.manglikTitle}</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <ManglikCard
                result={match.boy.manglik}
                labels={labels.manglik}
                names={names}
                heading={nameOf(match.boy, labels.form.boy)}
              />
              <ManglikCard
                result={match.girl.manglik}
                labels={labels.manglik}
                names={names}
                heading={nameOf(match.girl, labels.form.girl)}
              />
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

      {printing && match ? (
        <ReportSheet ref={reportRef} lang={locale}>
          <ReportPage
            title={title(match)}
            subtitle={`${nameOf(match.boy, labels.form.boy)} · ${nameOf(match.girl, labels.form.girl)}`}
            page={1}
            pages={1}
            generatedOn={formatLongDate(match.at.toISOString().slice(0, 10), locale)}
            labels={labels.pdf}
          >
            <div className="flex items-center gap-8">
              <ScoreRing
                score={match.milan.total}
                max={match.milan.max}
                caption={fillTemplate(labels.milan.outOf, { max: match.milan.max })}
                still
                className="w-36 shrink-0"
              />
              <div>
                <p className="font-display text-2xl font-semibold text-fg">
                  {labels.milan.verdicts[match.milan.verdict]}
                </p>
                <p className="mt-1 text-sm text-muted">{labels.milan.verdictTexts[match.milan.verdict]}</p>
              </div>
            </div>
            <div className="mt-6">{kootaTable(match, true)}</div>
            <ul className="mt-4 space-y-1 text-xs text-muted">
              {notes(match).map((note) => (
                <li key={note}>• {note}</li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {([match.boy, match.girl] as const).map((kundli, index) => (
                <div key={index} className="rounded-2xl border border-border p-4 text-sm">
                  <p className="font-semibold text-fg">
                    {nameOf(kundli, index === 0 ? labels.form.boy : labels.form.girl)}
                  </p>
                  <p className="text-muted">
                    {kundli.birth.date} · {formatClockTime(kundli.birth.time, labels.form.picker)} · {kundli.birth.place.name}
                  </p>
                  <p className="mt-1 text-fg">
                    {labels.manglik.title}: {labels.manglik.levels[kundli.manglik.level]}
                  </p>
                </div>
              ))}
            </div>
          </ReportPage>
        </ReportSheet>
      ) : null}
    </div>
  );
}
