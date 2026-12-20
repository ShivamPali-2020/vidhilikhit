"use client";

import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AskLink } from "@/components/common/astro/AskLink";
import { BirthFields, completeBirth, emptyBirth } from "@/components/common/astro/BirthFields";
import { birthSummary, type ToolLabels } from "@/components/common/astro/kundli-view";
import { ManglikCard } from "@/components/common/astro/ManglikCard";
import { NudgeCard } from "@/components/common/astro/NudgeCard";
import { ReportPage, ReportSheet } from "@/components/common/astro/report/ReportPage";
import { usePdfDownload } from "@/components/common/astro/report/use-pdf-download";
import { SavedDetailsBar } from "@/components/common/astro/SavedDetailsBar";
import { ToolActions } from "@/components/common/astro/ToolActions";
import { ToolCaution } from "@/components/common/astro/ToolCaution";
import { ToolBookCard } from "@/components/common/astro/ToolBookCard";
import { ToolFormCard } from "@/components/common/astro/ToolFormCard";
import { scrollBehavior } from "@/components/common/astro/use-birth-tool";
import { loadDrafts } from "@/components/common/astro/saved-birth";
import { SAVED_KEYS, SELF, useSavedDrafts } from "@/components/common/astro/use-saved-drafts";
import { meSnapshot, parseMe } from "@/lib/account/me";
import { clearHash, hashParams, readBirth, replaceHash, writeBirth } from "@/lib/astro/birth-link";
import { deviceDateKey } from "@/lib/astro/time";
import { grahaOf } from "@/lib/astro/zodiac";
import { fillTemplate, formatLongDate } from "@/lib/format";
import { trackTool } from "@/lib/insights/tracker";
import { askMessage, formatScore, milanAskLabel, NUDGE_DELAY_MS } from "@/lib/nudges";
import { fileSlug } from "@/lib/pdf/download-pdf";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, BirthDetails, Gender, Kundli, Locale, MilanResult, MilanToolContent, ToolBooking } from "@/types";
import { kootaValue } from "./koota-values";
import { KootaCards } from "./KootaCards";
import { MatchBand } from "./MatchBand";
import { PEOPLE, PERSON_COLOURS, type Person } from "./people";
import { ScoreRing } from "./ScoreRing";

type MilanToolProps = {
  content: MilanToolContent;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** The consultation the result card books (`toolBooking()`), or null for its plain link. */
  booking: ToolBooking | null;
};

type Match = { boy: Kundli; girl: Kundli; milan: MilanResult; at: Date };

/** Hash prefixes for the two people. */
const PREFIX = { boy: "b", girl: "g" } as const;

const isManglik = (kundli: Kundli) => kundli.manglik.level === "strong" || kundli.manglik.level === "mild";

/** The side of the form that is the signed-in person's own, from the gender in their profile. */
const SIDE_OF: Record<Gender, Person> = { male: "boy", female: "girl" };

/**
 * Kundli Milan: Ashtakoota guna matching out of 36 plus a Manglik check for
 * both partners. Calculated in the browser; shareable through the URL hash.
 * What the visitor types is remembered on this device (`useSavedDrafts`,
 * never sent anywhere), so coming back later finds the form filled in;
 * "Clear details" forgets it. A shared link opens its result without
 * overwriting the visitor's own saved details. With nothing saved yet, a
 * signed-in person who gave their gender finds their own details already on
 * their side (from this device's "your details"). Its nudges
 * (docs/sections/kundli-tool/SKILL.md → Nudges): "Ask Siddhesh" under the
 * verdict, worded for the score, the card's heading with both names and the
 * score, and a returning visitor's question line.
 */
export function MilanTool({ content, names, labels, locale, booking }: MilanToolProps) {
  const saved = useSavedDrafts(SAVED_KEYS.milan, PEOPLE);
  const { drafts } = saved;
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  // Which side was filled in with the person's own details (says so above the form).
  const [ownSide, setOwnSide] = useState<Person | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { printing, ref: reportRef, download, ask: pdfAsk, saved: pdfSaved } = usePdfDownload("milan", labels.pdf);
  const bandRef = useRef<HTMLDivElement>(null);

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
      trackTool("milan", "used");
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

  // A shared link opens straight into its result; otherwise the details saved on this device fill the form.
  const restore = useEffectEvent(() => {
    const params = hashParams();
    const boyBirth = readBirth(params, PREFIX.boy);
    const girlBirth = readBirth(params, PREFIX.girl);
    if (boyBirth && girlBirth) {
      saved.show({ boy: boyBirth, girl: girlBirth });
      void calculate(boyBirth, girlBirth);
      return;
    }
    if (saved.restore()) return;
    const gender = parseMe(meSnapshot())?.gender;
    const own = loadDrafts(SAVED_KEYS.self, SELF)?.self;
    if (!gender || !own) return;
    const side = SIDE_OF[gender];
    saved.show({ boy: emptyBirth(), girl: emptyBirth(), [side]: own });
    setOwnSide(side);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, []);

  const clearDetails = () => {
    saved.clear();
    setOwnSide(null);
    setMatch(null);
    setShowErrors(false);
    setError(null);
    clearHash();
  };

  const submit = () => {
    setShowErrors(true);
    const boyBirth = completeBirth(drafts.boy);
    const girlBirth = completeBirth(drafts.girl);
    if (boyBirth && girlBirth) void calculate(boyBirth, girlBirth);
  };

  const nameOf = (kundli: Kundli, fallback: string) => kundli.birth.name.trim() || fallback;
  const title = (result: Match) =>
    result.boy.birth.name.trim() && result.girl.birth.name.trim()
      ? fillTemplate(content.resultsTitle, { boy: result.boy.birth.name.trim(), girl: result.girl.birth.name.trim() })
      : content.resultsTitleNoName;
  const personNames = (result: Match): Record<Person, string> => ({
    boy: nameOf(result.boy, labels.form.boy),
    girl: nameOf(result.girl, labels.form.girl),
  });

  /** Fixed-width koota table for the A4 PDF (the screen shows `KootaCards`). */
  const reportTable = (result: Match) => (
    <div className="overflow-hidden rounded-2xl border border-border">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-subtle text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-1.5">
              {labels.milan.koota}
            </th>
            <th scope="col" className="px-3 py-1.5">
              {nameOf(result.boy, labels.form.boy)}
            </th>
            <th scope="col" className="px-3 py-1.5">
              {nameOf(result.girl, labels.form.girl)}
            </th>
            <th scope="col" className="px-3 py-1.5 text-right">
              {labels.milan.points}
            </th>
          </tr>
        </thead>
        <tbody>
          {result.milan.kootas.map((koota) => (
            <tr key={koota.id} className="border-t border-border/70 align-top">
              <th scope="row" className="px-3 py-1.5">
                <span className="block font-semibold text-fg">{names.kootas[koota.id].name}</span>
                <span className="block text-xs font-normal text-muted">{names.kootas[koota.id].meaning}</span>
              </th>
              <td className="px-3 py-1.5">{kootaValue(koota.id, result.boy, names)}</td>
              <td className="px-3 py-1.5">{kootaValue(koota.id, result.girl, names)}</td>
              <td className="px-3 py-1.5 text-right">
                <span className="font-semibold tabular-nums text-fg">
                  {koota.score}/{koota.max}
                </span>
                <span className="ml-auto mt-1.5 block h-1.5 w-20 overflow-hidden rounded-full bg-border">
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

  const exceptions = (result: Match): string[] =>
    [
      result.milan.nadiException ? labels.milan.nadiException : null,
      result.milan.bhakootException ? labels.milan.bhakootException : null,
    ].filter((note): note is string => note !== null);
  const manglikNote = (result: Match) =>
    result.milan.manglikBalanced ? labels.milan.manglikBalanced : labels.milan.manglikUnbalanced;

  const ask = labels.ask;
  const savedBirths = [completeBirth(drafts.boy), completeBirth(drafts.girl)].filter((birth): birth is BirthDetails => birth !== null);
  const welcome =
    saved.restored && ownSide === null && savedBirths.length === 2 ? (
      <AskLink
        tool="milan"
        label={ask.welcome}
        hint={ask.hint}
        message={askMessage(ask, fillTemplate(ask.welcomeMessage, { tool: ask.tools.milan }), savedBirths, locale)}
      />
    ) : null;
  const verdictMessage = (result: Match) =>
    askMessage(ask, fillTemplate(ask.milan.message, { score: formatScore(result.milan.total) }), [result.boy.birth, result.girl.birth], locale);
  const verdictAsk = (result: Match) => (
    <AskLink tool="milan" tone="dark" label={milanAskLabel(ask, result.milan)} hint={ask.hint} message={verdictMessage(result)} />
  );
  const cardTitle = (result: Match) =>
    result.boy.birth.name.trim() && result.girl.birth.name.trim()
      ? fillTemplate(ask.milan.card, { boy: result.boy.birth.name.trim(), girl: result.girl.birth.name.trim(), score: formatScore(result.milan.total) })
      : content.cta.title;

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
        {saved.hasDetails ? (
          <SavedDetailsBar
            restored={saved.restored || ownSide !== null}
            message={ownSide ? fillTemplate(labels.saved.ownSide, { side: labels.form[ownSide] }) : undefined}
            labels={labels.saved}
            onClear={clearDetails}
            ask={welcome}
            className="mb-6"
          />
        ) : null}
        <div className="grid gap-8 lg:grid-cols-2">
          {PEOPLE.map((person) => (
            // Phones: a divider line with the name instead of a padded box, leaving the fields more room.
            <fieldset
              key={person}
              className="min-w-0 border-t border-border pt-3 sm:rounded-3xl sm:border sm:p-5"
            >
              <legend className="flex items-center gap-2 px-2 font-display text-xl font-semibold text-fg">
                {/* The same colour marks this person in the results. */}
                <span aria-hidden className={cn("size-2.5 rounded-full", PERSON_COLOURS[person].dot)} />
                {labels.form[person]}
              </legend>
              <BirthFields
                value={drafts[person]}
                onChange={(value) => saved.edit(person, value)}
                labels={labels.form}
                locale={locale}
                showErrors={showErrors}
                compact
              />
            </fieldset>
          ))}
        </div>
      </ToolFormCard>

      {match ? (
        <div ref={resultsRef} className="scroll-mt-24 space-y-8" aria-live="polite">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <h2 className="break-words font-display text-3xl font-semibold text-fg md:text-4xl">{title(match)}</h2>
            <ToolActions
              labels={labels.actions}
              shareTitle={title(match)}
              onDownload={() =>
                download(
                  `vidhilikhit-kundli-milan-${fileSlug(`${match.boy.birth.name} ${match.girl.birth.name}`)}.pdf`,
                  title(match),
                )
              }
              onEdit={() => formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })}
            />
          </div>

          <div ref={bandRef}>
            <MatchBand people={match} milan={match.milan} names={names} labels={labels} locale={locale} ask={verdictAsk(match)} />
          </div>

          <ToolCaution
            labels={labels.caution}
            locale={locale}
            action={{ label: content.cta.label, href: content.cta.href }}
          />

          <div className="space-y-4">
            <KootaCards
              people={match}
              personNames={personNames(match)}
              milan={match.milan}
              names={names}
              labels={labels}
            />
            {exceptions(match).length > 0 ? (
              <ul className="space-y-2">
                {exceptions(match).map((note) => (
                  <li key={note} className="flex gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-fg">
                    <Info className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                    {note}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div>
            <h3 className="font-display text-2xl font-semibold text-fg">{labels.milan.manglikTitle}</h3>
            <p
              className={cn(
                "mt-4 flex gap-3 rounded-2xl p-4 text-sm",
                match.milan.manglikBalanced
                  ? "bg-emerald-600/10 text-emerald-900 dark:text-emerald-200"
                  : "bg-amber-500/10 text-amber-900 dark:text-amber-200",
              )}
            >
              {match.milan.manglikBalanced ? (
                <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              {manglikNote(match)}
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {PEOPLE.map((person) => (
                <ManglikCard
                  key={person}
                  result={match[person].manglik}
                  labels={labels.manglik}
                  names={names}
                  heading={personNames(match)[person]}
                />
              ))}
            </div>
          </div>

          <ToolBookCard
            title={cardTitle(match)}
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
        tool="milan"
        title={match ? cardTitle(match) : content.cta.title}
        text={ask.popup.milan}
        message={match ? verdictMessage(match) : ""}
        booking={booking}
        href={content.cta.href}
        labels={ask.popup}
        locale={locale}
        armed={match !== null}
        watch={bandRef}
        delayMs={NUDGE_DELAY_MS}
        pdfSaved={pdfSaved}
      />

      {printing && match ? (
        <ReportSheet ref={reportRef} lang={locale} ask={pdfAsk}>
          <ReportPage
            title={title(match)}
            details={[
              `${labels.form.boy}: ${nameOf(match.boy, labels.form.boy)}`,
              `${labels.form.girl}: ${nameOf(match.girl, labels.form.girl)}`,
            ]}
            page={1}
            pages={1}
            generatedOn={formatLongDate(deviceDateKey(match.at), locale)}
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
            <div className="mt-6">{reportTable(match)}</div>
            <ul className="mt-4 space-y-1 text-xs text-muted">
              {[manglikNote(match), ...exceptions(match)].map((note) => (
                <li key={note}>• {note}</li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {([match.boy, match.girl] as const).map((kundli, index) => (
                <div key={index} className="rounded-2xl border border-border p-4 text-sm">
                  <p className="font-semibold text-fg">
                    {nameOf(kundli, index === 0 ? labels.form.boy : labels.form.girl)}
                  </p>
                  <p className="text-muted">{birthSummary(kundli.birth, labels, locale).join(" · ")}</p>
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
