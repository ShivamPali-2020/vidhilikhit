"use client";

import { ArrowRight, Loader2, MoonStar, RotateCcw } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useId, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { DEFAULT_TIME } from "@/components/common/astro/BirthFields";
import { PlaceSearch } from "@/components/common/astro/PlaceSearch";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { DateSelect } from "@/components/common/form/DateSelect";
import { hintClass, labelClass } from "@/components/common/form/styles";
import { TimeSelect } from "@/components/common/form/TimeSelect";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { rashiSlugs } from "@/config/horoscope.config";
import { useMyRashi } from "@/hooks/use-my-rashi";
import { rememberRashi } from "@/lib/account/my-rashi";
import { fillTemplate, formatClockTime } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type { AstroNames, GeoPlace, Locale, UiDictionary } from "@/types";

type FindRashiProps = {
  names: AstroNames;
  labels: UiDictionary["horoscope"];
  formLabels: UiDictionary["tools"]["form"];
  locale: Locale;
};

type Draft = { date: string; time: string; noTime: boolean; place: GeoPlace | null };
/** Without a birth time, on a day the Moon changed sign: both rashis and when it moved on (`HH:MM`). */
type Choice = { first: number; second: number; changeAt: string };

const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";
const emptyDraft = (): Draft => ({ date: "", time: "", noTime: false, place: null });

/**
 * "Find my rashi" at the top of the Rashifal page: the Moon sign from the
 * birth date, place and time (or the whole day, when the time isn't known,
 * which may give two rashis and the time the Moon moved on). The rashi found
 * is remembered on this device (`rememberRashi`), so it's marked on the cards,
 * starts the home page's wheel and shows in the menu. Once known (or from a
 * signed-in person's profile), the card shows it with today's reading.
 */
export function FindRashi({ names, labels, formLabels, locale }: FindRashiProps) {
  const t = labels.find;
  const ids = { title: useId(), place: useId(), dateError: useId(), timeError: useId(), noTime: useId() };
  const mine = useMyRashi();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const name = (rashi: number) => at(names.rashis, rashi).name;
  const clock = (time: string) => formatClockTime(time, formLabels.picker);

  const set = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setProblem(false);
  };

  const start = () => {
    setDraft(emptyDraft());
    setTried(false);
    setProblem(false);
    setChoice(null);
    setOpen(true);
  };

  const keep = (rashi: number) => {
    rememberRashi(rashi);
    setChoice(null);
    setOpen(false);
  };

  const find = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!draft.date || !draft.place || (!draft.noTime && !draft.time)) return;
    setBusy(true);
    setProblem(false);
    try {
      const { findMoonRashi } = await import("@/lib/astro/rashi-finder");
      const finding = findMoonRashi(draft.date, draft.noTime ? null : draft.time, draft.place.timeZone);
      if ("rashi" in finding) keep(finding.rashi);
      else setChoice(finding);
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
    }
  };

  const view = choice ? "choice" : open ? "form" : mine.rashi !== null ? "known" : "intro";
  // Said by screen readers when a rashi is found (the card's views swap, so they're not live themselves).
  const announcement =
    view === "known" && mine.rashi !== null
      ? fillTemplate(t.yours, { rashi: name(mine.rashi) })
      : view === "choice" && choice
        ? fillTemplate(t.either, { first: name(choice.first), second: name(choice.second) })
        : "";

  return (
    <section
      id="find-rashi"
      aria-labelledby={ids.title}
      className="mx-auto max-w-3xl scroll-mt-28 rounded-[2rem] border border-accent-ink/25 bg-gradient-to-br from-accent/10 via-surface to-surface p-5 sm:p-7"
    >
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={view === "known" ? `known-${mine.rashi}` : view}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
        >
          {view === "known" && mine.rashi !== null ? (
            <div>
              <div className="flex items-start gap-4 sm:items-center sm:gap-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold sm:size-16 sm:rounded-3xl">
                  <RashiGlyph rashi={mine.rashi} className="size-7 sm:size-9" />
                </span>
                <div className="min-w-0">
                  <h2 id={ids.title} className="font-display text-2xl font-semibold text-fg">
                    {fillTemplate(t.yours, { rashi: name(mine.rashi) })}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{mine.from === "found" ? fillTemplate(t.fromBirth, { rashi: name(mine.rashi) }) : t.fromProfile}</p>
                </div>
              </div>
              {/* Under the words on wide screens; the card's full width on phones, so the button never wraps. */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:pl-[5.25rem]">
                <ButtonLink href={`/horoscope/today/${at(rashiSlugs, mine.rashi)}/`} locale={locale}>
                  {fillTemplate(t.read, { rashi: name(mine.rashi) })}
                  <ArrowRight className="size-4" aria-hidden />
                </ButtonLink>
                <button type="button" onClick={start} className="text-sm font-semibold text-accent-ink hover:underline">
                  {t.again}
                </button>
                {mine.from === "found" ? (
                  <button type="button" onClick={() => rememberRashi(null)} className="text-sm text-muted hover:text-fg hover:underline">
                    {t.forget}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {view === "intro" ? (
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center sm:gap-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold sm:size-16 sm:rounded-3xl">
                  <MoonStar className="size-6 sm:size-8" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 id={ids.title} className="font-display text-2xl font-semibold text-fg">
                    {t.title}
                  </h2>
                  <p className="mt-1 text-sm text-muted">{t.text}</p>
                </div>
              </div>
              <Button onClick={start} className="shrink-0 self-start sm:self-auto">
                {t.open}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
          ) : null}

          {view === "form" ? (
            <form onSubmit={find} noValidate>
              <h2 id={ids.title} className="font-display text-2xl font-semibold text-fg">
                {t.title}
              </h2>
              <p className="mt-1 text-sm text-muted">{t.text}</p>
              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-x-4">
                <fieldset className="min-w-0" aria-describedby={tried && !draft.date ? ids.dateError : undefined}>
                  <legend className={labelClass}>{formLabels.date}</legend>
                  <div className="mt-1.5">
                    <DateSelect
                      value={draft.date}
                      onChange={(date) => set({ date })}
                      locale={locale}
                      labels={formLabels.picker}
                      max={`${new Date().getFullYear()}-12-31`}
                      invalid={tried && !draft.date}
                    />
                  </div>
                  {tried && !draft.date ? (
                    <p id={ids.dateError} className={errorClass}>
                      {formLabels.picker.dateRequired}
                    </p>
                  ) : null}
                </fieldset>
                <fieldset className="min-w-0" aria-describedby={tried && !draft.noTime && !draft.time ? ids.timeError : undefined}>
                  <legend className={labelClass}>{formLabels.time}</legend>
                  {draft.noTime ? (
                    <p className={hintClass}>{t.noTimeHint}</p>
                  ) : (
                    <div className="mt-1.5">
                      <TimeSelect
                        value={draft.time}
                        onChange={(time) => set({ time })}
                        labels={formLabels.picker}
                        fallback={DEFAULT_TIME}
                        invalid={tried && !draft.time}
                      />
                    </div>
                  )}
                  {tried && !draft.noTime && !draft.time ? (
                    <p id={ids.timeError} className={errorClass}>
                      {formLabels.picker.timeRequired}
                    </p>
                  ) : null}
                  <label htmlFor={ids.noTime} className="mt-2.5 flex cursor-pointer items-center gap-2 text-sm text-fg">
                    <input
                      id={ids.noTime}
                      type="checkbox"
                      checked={draft.noTime}
                      onChange={(event) => set({ noTime: event.target.checked })}
                      className="size-4 shrink-0 accent-primary"
                    />
                    {t.noTime}
                  </label>
                </fieldset>
                <div className="md:col-span-2">
                  <PlaceSearch id={ids.place} value={draft.place} onChange={(place) => set({ place })} labels={formLabels} invalid={tried && !draft.place} />
                </div>
              </div>
              {problem ? (
                <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
                  {t.problem}
                </p>
              ) : null}
              <div className="mt-6 flex flex-wrap gap-2">
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MoonStar className="size-4" aria-hidden />}
                  {busy ? t.working : t.submit}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
                  {t.cancel}
                </Button>
              </div>
            </form>
          ) : null}

          {view === "choice" && choice ? (
            <div>
              <h2 id={ids.title} className="font-display text-2xl font-semibold text-fg">
                {fillTemplate(t.either, { first: name(choice.first), second: name(choice.second) })}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {fillTemplate(t.eitherText, { first: name(choice.first), second: name(choice.second), time: clock(choice.changeAt) })}
              </p>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    [choice.first, t.pickBefore],
                    [choice.second, t.pickAfter],
                  ] as const
                ).map(([rashi, template]) => (
                  <button
                    key={rashi}
                    type="button"
                    onClick={() => keep(rashi)}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-4 text-left transition-colors hover:border-accent-ink/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
                      <RashiGlyph rashi={rashi} className="size-6" />
                    </span>
                    <span className="font-medium text-fg">{fillTemplate(template, { rashi: name(rashi), time: clock(choice.changeAt) })}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={start} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
                <RotateCcw className="size-3.5" aria-hidden />
                {t.again}
              </button>
            </div>
          ) : null}
        </m.div>
      </AnimatePresence>
    </section>
  );
}
