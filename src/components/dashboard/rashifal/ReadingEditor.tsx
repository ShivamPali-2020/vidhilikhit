"use client";

import { ChevronDown, ExternalLink, Loader2, Sparkles, Trash2 } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useRef, useState } from "react";
import { AreaMeters } from "@/components/common/astro/rashifal/AreaMeters";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { Button } from "@/components/common/Button";
import { labelClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { rashiSlugs } from "@/config/horoscope.config";
import { removeWrittenReading, saveWrittenReading } from "@/lib/dashboard/rashifal-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { LifeArea, Locale, RashifalPeriod, RashifalReading, UiDictionary, WrittenReading } from "@/types";
import { useDashboard } from "../DashboardShell";
import { SmartText } from "../writing/SmartText";
import { IST } from "../parts";
import { useToast } from "../ui/Toaster";

const MIN = 20;
const MAX = 3000;

/** A reading's meter scores. */
export const scoresOf = (reading: RashifalReading): Record<LifeArea, number> => ({
  love: reading.areas.love.score,
  career: reading.areas.career.score,
  health: reading.areas.health.score,
  money: reading.areas.money.score,
});

/** The period being written for. */
export type ReadingTarget = {
  period: WrittenReading["period"];
  periodKey: string;
  /** "Today · Sunday, 1 November 2026". */
  label: string;
  /** "1 November": when a reading written ahead starts showing. */
  starts: string;
  /** Whether the website shows this period now (today, tomorrow, this week, this month). */
  live: boolean;
  /** The website's tab for it, when it has one. */
  sitePeriod: RashifalPeriod | null;
};

type ReadingEditorProps = {
  rashi: number;
  /** "Mesh" and "Aries". */
  name: { name: string; western: string };
  locale: Locale;
  language: string;
  target: ReadingTarget;
  /** The calculated reading (null while it's worked out). */
  reading: RashifalReading | null;
  written: WrittenReading | undefined;
  labels: UiDictionary["horoscope"];
  onChange: (change: { saved?: WrittenReading; removed?: WrittenReading }) => void;
};

/**
 * One rashi's reading for a period: the calculated words (with its meters),
 * and Siddhesh's own, written from scratch or starting from the calculated
 * ones. Saving shows it on the website at once; removing brings the
 * calculated one back (with Undo). Keyed by the written reading's id, so it
 * starts afresh when one is added or removed.
 */
export function ReadingEditor({ rashi, name, locale, language, target, reading, written, labels, onChange }: ReadingEditorProps) {
  const { content } = useDashboard();
  const r = content.rashifal.readings;
  const toast = useToast();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(written?.text ?? "");
  const [showCalculated, setShowCalculated] = useState(!written);
  const [busy, setBusy] = useState<"saving" | "removing" | null>(null);
  const [tried, setTried] = useState(false);

  const trimmed = text.trim();
  const short = trimmed.length < MIN;
  const dirty = trimmed !== (written?.text ?? "").trim();
  const failed = () => toast({ text: content.common.error, tone: "error" });

  const save = async () => {
    setTried(true);
    if (short) return field.current?.focus();
    setBusy("saving");
    try {
      const saved = await saveWrittenReading({ period: target.period, periodKey: target.periodKey, rashi, lang: locale, text }, written ?? null);
      setText(saved.text);
      setTried(false);
      onChange({ saved });
      toast({ text: target.live ? r.savedNow : fillTemplate(r.savedLater, { date: target.starts }) });
    } catch {
      failed();
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!written) return;
    setBusy("removing");
    try {
      await removeWrittenReading(written.id);
      onChange({ removed: written });
      toast({
        text: r.removed,
        action: {
          label: content.common.undo,
          run: () => {
            saveWrittenReading(written, null).then((saved) => onChange({ saved }), failed);
          },
        },
      });
    } catch {
      failed();
      setBusy(null);
    }
  };

  const startFromCalculated = () => {
    if (!reading) return;
    setText(reading.paragraphs.join("\n\n"));
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(0, 0);
      field.current?.scrollTo({ top: 0 });
    });
  };

  const status = written ? (target.live ? r.live : fillTemplate(r.waiting, { date: target.starts })) : r.notWritten;

  return (
    <div className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-indigo text-brand-gold ring-4 ring-brand-gold/15" aria-hidden>
          <RashiGlyph rashi={rashi} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold text-fg">
            {name.name} <span className="text-base font-normal text-muted">· {name.western}</span>
          </h2>
          <p className="text-sm text-muted">{target.label}</p>
        </div>
        {target.sitePeriod ? (
          <a
            href={`/${locale}/horoscope/${target.sitePeriod}/${rashiSlugs[rashi]}/`}
            target="_blank"
            rel="noreferrer"
            aria-label={r.view}
            title={r.view}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ExternalLink className="size-4" aria-hidden />
          </a>
        ) : null}
      </div>

      <p
        className={cn(
          "mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold",
          written ? "bg-brand-gold/15 text-accent-ink" : "bg-subtle text-muted",
        )}
      >
        <span className={cn("size-1.5 rounded-full", written ? "bg-brand-gold" : "bg-muted/60")} aria-hidden />
        {status}
      </p>

      {written ? (
        <button
          type="button"
          onClick={() => setShowCalculated(!showCalculated)}
          aria-expanded={showCalculated}
          className="mt-4 flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ChevronDown className={cn("size-4 transition-transform duration-200", showCalculated && "rotate-180")} aria-hidden />
          {showCalculated ? r.hideCalculated : r.showCalculated}
        </button>
      ) : null}
      <AnimatePresence initial={false}>
        {showCalculated ? (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_SOFT }}
            className="overflow-hidden"
          >
            <div className="mt-4 rounded-2xl bg-subtle/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  <Sparkles className="size-3.5 text-accent-ink" aria-hidden />
                  {r.calculated}
                </p>
                {!trimmed && reading ? (
                  <button
                    type="button"
                    onClick={startFromCalculated}
                    className="inline-flex h-8 items-center rounded-full border border-border bg-surface px-3 text-xs font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {r.useCalculated}
                  </button>
                ) : null}
              </div>
              {reading ? (
                <>
                  <div lang={locale} className="mt-3 space-y-2.5 text-sm leading-relaxed text-fg">
                    {reading.paragraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                  <AreaMeters compact columns={1} scores={scoresOf(reading)} labels={labels} className="mt-4 sm:grid-cols-2" />
                  <p className="mt-3 text-xs text-muted">{r.meters}</p>
                </>
              ) : (
                <div className="mt-3 space-y-2" aria-hidden>
                  {["w-11/12", "w-4/5", "w-3/5"].map((width) => (
                    <div key={width} className={cn("h-3.5 animate-pulse rounded-full bg-border/70", width)} />
                  ))}
                </div>
              )}
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>

      <label className="mt-5 block">
        <span className={labelClass}>{r.yourReading}</span>
        <SmartText
          fieldRef={(node) => {
            field.current = node as HTMLTextAreaElement | null;
          }}
          value={text}
          onChange={setText}
          language={locale}
          rows={8}
          maxLength={MAX}
          placeholder={fillTemplate(r.placeholder, { language })}
          aria-invalid={(tried && short) || undefined}
          className="mt-1.5 w-full resize-y rounded-2xl border border-border bg-bg px-4 py-3 text-base leading-relaxed text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-600 sm:text-sm dark:aria-[invalid=true]:border-rose-400"
        />
      </label>
      <div className="mt-1 flex items-start justify-between gap-3 text-xs">
        <span className="text-rose-700 dark:text-rose-300" aria-live="polite">
          {tried && short ? r.tooShort : ""}
        </span>
        <span className="shrink-0 tabular-nums text-muted">{fillTemplate(r.count, { count: text.length })}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button disabled={!dirty || busy !== null} onClick={save}>
          {busy === "saving" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {written ? r.update : r.save}
        </Button>
        {written ? (
          <Button variant="ghost" disabled={busy !== null} onClick={remove} className="text-rose-700 hover:bg-rose-600/10 dark:text-rose-300">
            {busy === "removing" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            {r.remove}
          </Button>
        ) : null}
        {written ? <p className="ml-auto text-xs text-muted">{fillTemplate(r.updated, { time: formatDateTime(written.updatedAt, "en", IST) })}</p> : null}
      </div>
    </div>
  );
}
