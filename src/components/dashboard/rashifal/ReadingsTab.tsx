"use client";

import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { scrollBehavior } from "@/components/common/astro/use-birth-tool";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { i18nConfig } from "@/config/i18n.config";
import { periodRange } from "@/lib/astro/rashifal-periods";
import { addDays } from "@/lib/astro/time";
import { loadWrittenReadings } from "@/lib/dashboard/rashifal-data";
import { fillTemplate, formatDayMonth, formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, RashifalPeriod, UiDictionary, WrittenReading } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Segmented } from "../ui/controls";
import { ReadingEditor, type ReadingTarget } from "./ReadingEditor";
import type { RashifalEngine } from "./use-rashifal-engine";

type Mode = WrittenReading["period"];

/** How far ahead readings can be written. */
const AHEAD: Record<Mode, number> = { daily: 30, weekly: 8, monthly: 3 };
/** The generator's period for each mode (any day's reading is a "today" reading of that day). */
const ENGINE_PERIOD: Record<Mode, RashifalPeriod> = { daily: "today", weekly: "weekly", monthly: "monthly" };

/** A date inside the period `step` periods after the current one. */
const dateAt = (mode: Mode, step: number, today: string): string => {
  if (mode === "daily") return addDays(today, step);
  if (mode === "weekly") return addDays(periodRange("weekly", today).start, step * 7);
  const [year = 2026, month = 1] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 10);
};

/** The website's tab for a period, when it shows it now. */
const sitePeriodOf = (mode: Mode, step: number): RashifalPeriod | null => {
  if (mode === "daily") return step === 0 ? "today" : step === 1 ? "tomorrow" : null;
  return step === 0 ? ENGINE_PERIOD[mode] : null;
};

type Written = { status: "loading" } | { status: "error" } | { status: "ready"; list: WrittenReading[] };

/**
 * The "Your readings" tab: pick a day, week or month (now or ahead) and a
 * language; the twelve rashis show which have Siddhesh's own reading; the
 * picked one opens beside them (below on phones) to write.
 */
export function ReadingsTab({ engine, labels }: { engine: RashifalEngine; labels: UiDictionary["horoscope"] }) {
  const { content } = useDashboard();
  const t = content.rashifal;
  const r = t.readings;
  const editorRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("daily");
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [locale, setLocale] = useState<Locale>(i18nConfig.defaultLocale);
  const [rashi, setRashi] = useState(0);
  const [written, setWritten] = useState<Record<string, Written>>({});
  const [attempt, setAttempt] = useState(0);

  const date = dateAt(mode, step, engine.today);
  const enginePeriod = ENGINE_PERIOD[mode];
  const range = periodRange(enginePeriod, date);
  const listKey = `${mode}:${range.key}`;
  const entry = written[listKey];

  // Loaded afresh each time a period opens (one seen before shows at once meanwhile); `attempt` retries.
  const periodKey = range.key;
  useEffect(() => {
    let active = true;
    loadWrittenReadings(mode, periodKey).then(
      (list) => active && setWritten((all) => ({ ...all, [`${mode}:${periodKey}`]: { status: "ready", list } })),
      () => active && setWritten((all) => (all[`${mode}:${periodKey}`]?.status === "ready" ? all : { ...all, [`${mode}:${periodKey}`]: { status: "error" } })),
    );
    return () => {
      active = false;
    };
  }, [mode, periodKey, attempt]);

  // The sky is worked out once per period; each rashi's words are quick.
  const readings = Array.from({ length: 12 }, (_, index) => engine.reading(enginePeriod, date, index, locale, engine.published[locale]));

  const list = entry?.status === "ready" ? entry.list : [];
  const mine = (index: number, code = locale) => list.find((item) => item.rashi === index && item.lang === code);
  const countIn = (code: Locale) => list.filter((item) => item.lang === code).length;
  const count = countIn(locale);

  const relative =
    step === 0
      ? { daily: r.relative.today, weekly: r.relative.thisWeek, monthly: r.relative.thisMonth }[mode]
      : step === 1
        ? { daily: r.relative.tomorrow, weekly: r.relative.nextWeek, monthly: r.relative.nextMonth }[mode]
        : null;
  const dates = formatPeriod(enginePeriod, range.start, range.end, "en");
  const target: ReadingTarget = {
    period: mode,
    periodKey: range.key,
    label: relative ? `${relative} · ${dates}` : dates,
    starts: formatDayMonth(range.start, "en"),
    live: sitePeriodOf(mode, step) !== null,
    sitePeriod: sitePeriodOf(mode, step),
  };

  const move = (by: number) => {
    setDirection(by);
    setStep(Math.min(AHEAD[mode], Math.max(0, step + by)));
  };

  const pick = (index: number) => {
    setRashi(index);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }));
    }
  };

  const update = ({ saved, removed }: { saved?: WrittenReading; removed?: WrittenReading }) =>
    setWritten((all) => {
      const current = all[listKey];
      if (current?.status !== "ready") return all;
      let next = current.list;
      if (removed) next = next.filter((item) => item.id !== removed.id);
      if (saved) next = [...next.filter((item) => item.id !== saved.id && !(item.rashi === saved.rashi && item.lang === saved.lang)), saved];
      return { ...all, [listKey]: { status: "ready", list: next } };
    });

  const languages = content.booking.languages;
  const names = engine.names.en.rashis;
  const own = mine(rashi);

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-muted">{r.intro}</p>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label={r.period}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setStep(0);
          }}
          options={(["daily", "weekly", "monthly"] as const).map((value) => ({ value, label: r.modes[value] }))}
        />
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-1 rounded-full border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={step === 0}
            aria-label={r.earlier}
            className="grid size-9 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <div className="relative min-w-0 flex-1 overflow-hidden text-center" aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <m.p
                key={listKey}
                custom={direction}
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: EASE_OUT_SOFT }}
                className="truncate px-1 text-sm"
              >
                {relative ? <span className="font-semibold text-fg">{relative} · </span> : null}
                <span className={relative ? "text-muted" : "font-semibold text-fg"}>{dates}</span>
              </m.p>
            </AnimatePresence>
          </div>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={step === AHEAD[mode]}
            aria-label={r.later}
            className="grid size-9 shrink-0 place-items-center rounded-full text-fg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        <Segmented
          label={t.language}
          value={locale}
          onChange={setLocale}
          options={i18nConfig.locales.map((code) => ({ value: code, label: countIn(code) > 0 ? `${languages[code]} · ${countIn(code)}` : languages[code] }))}
        />
      </div>

      {entry?.status === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-600/[0.07] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-fg">{r.loadError}</p>
          <Button variant="secondary" className="h-9 px-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section aria-label={r.rashis}>
          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {entry?.status !== "ready" ? " " : count === 0 ? r.writtenNone : count === 1 ? r.writtenOne : fillTemplate(r.written, { count })}
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
            {names.map((rashiName, index) => {
              const picked = index === rashi;
              const yours = Boolean(mine(index));
              return (
                <li key={rashiName.name}>
                  <button
                    type="button"
                    onClick={() => pick(index)}
                    aria-pressed={picked}
                    className={cn(
                      "group relative flex w-full flex-col items-center gap-1.5 rounded-2xl border px-2 pb-3 pt-4 text-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      picked ? "border-primary bg-primary/[0.06]" : "border-border bg-surface hover:border-accent-ink/40",
                    )}
                  >
                    {picked ? <m.span layoutId="rashifal-pick" className="absolute inset-0 rounded-2xl ring-2 ring-primary" transition={{ type: "spring", stiffness: 500, damping: 38 }} /> : null}
                    <span
                      className={cn(
                        "grid size-10 place-items-center rounded-full transition-colors",
                        yours ? "bg-brand-gold text-brand-indigo" : "bg-subtle text-accent-ink group-hover:bg-brand-gold/20",
                      )}
                      aria-hidden
                    >
                      <RashiGlyph rashi={index} className="size-5" />
                    </span>
                    <span className="text-sm font-semibold leading-tight text-fg">{rashiName.name}</span>
                    <span className="text-[11px] leading-none text-muted">{rashiName.western}</span>
                    <AnimatePresence>
                      {yours ? (
                        <m.span
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.6 }}
                          transition={{ type: "spring", stiffness: 520, damping: 30 }}
                          className="absolute right-1.5 top-1.5 rounded-full bg-brand-gold px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-indigo"
                        >
                          {r.yours}
                        </m.span>
                      ) : null}
                    </AnimatePresence>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <div ref={editorRef} className="scroll-mt-20 lg:sticky lg:top-8">
          {entry?.status === "ready" ? (
            <ReadingEditor
              key={`${listKey}:${locale}:${rashi}:${own?.id ?? "none"}`}
              rashi={rashi}
              name={names[rashi] ?? { name: "", western: "" }}
              locale={locale}
              language={languages[locale]}
              target={target}
              reading={readings[rashi] ?? null}
              written={own}
              labels={labels}
              onChange={update}
            />
          ) : (
            <div className="h-96 animate-pulse rounded-3xl border border-border bg-surface" aria-hidden />
          )}
        </div>
      </div>
    </div>
  );
}
