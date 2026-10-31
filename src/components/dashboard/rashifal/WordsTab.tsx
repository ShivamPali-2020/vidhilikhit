"use client";

import { ChevronDown, Eye, RotateCw, Search } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useDeferredValue, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { rashifalPeriods } from "@/config/horoscope.config";
import { i18nConfig } from "@/config/i18n.config";
import { diffPatch, mergePatch } from "@/lib/content/patch";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import {
  getAt,
  groupOf,
  locateText,
  markText,
  placeholdersOf,
  setAt,
  textsOf,
  WORD_GROUPS,
  wordKey,
  wordProblems,
  type WordField,
  type WordGroupKey,
  type WordPath,
  type WordProblem,
} from "@/lib/dashboard/rashifal-words";
import { fillTemplate, formatDayMonth, formatList } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { LifeArea, Locale, RashifalPeriod, RashifalTemplates, UiDictionary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Segmented } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { SentenceField } from "./SentenceField";
import type { RashifalEngine } from "./use-rashifal-engine";
import { WordsPreview } from "./WordsPreview";

type Words = { seed: RashifalTemplates; saved: RashifalTemplates; draft: RashifalTemplates };
type Load = { status: "loading" } | { status: "error" } | { status: "ready"; words: Record<Locale, Words> };
type Focus = { path: WordPath; variant: number | undefined };

const documentKey = (locale: Locale) => `rashifal:${locale}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Labels of texts that are one sentence each (not by house, nakshatra or day). */
const SINGLE = ["nakshatraIntro", "bestDays", "carefulDays", "quiet", "sunShift", "ingress", "retrograde", "direct"] as const;
type Single = (typeof SINGLE)[number];

/** Whether a field has a problem worth showing (an empty text only once a save was tried). */
const fieldProblems = (field: WordField, problems: Map<string, WordProblem>, tried: boolean): boolean => {
  const key = wordKey(field.path);
  for (const [at, problem] of problems) {
    if ((at === key || (field.variants && at.startsWith(`${key}.`))) && (tried || problem.kind !== "empty")) return true;
  }
  return false;
};

/**
 * The "Sentences" tab: the Rashifal text library in each language, a group
 * at a time (or found by search). The preview finds where the sentence with
 * the cursor shows in today's, tomorrow's, this week's or this month's
 * readings and lights it up. Saved as `rashifal:<lang>` drafts; live after
 * Publish.
 */
export function WordsTab({ engine, labels }: { engine: RashifalEngine; labels: UiDictionary["horoscope"] }) {
  const { content } = useDashboard();
  const t = content.rashifal;
  const w = t.words;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const previewBox = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [locale, setLocale] = useState<Locale>(i18nConfig.defaultLocale);
  const [group, setGroup] = useState<WordGroupKey>("areas");
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim().toLowerCase());
  const [focus, setFocus] = useState<Focus | null>(null);
  const [pick, setPick] = useState<{ period: RashifalPeriod; rashi: number }>({ period: "today", rashi: 0 });
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    let active = true;
    const locales = i18nConfig.locales;
    loadDocuments(locales.map(documentKey)).then(
      (rows) => {
        if (!active) return;
        const drafts = new Map(rows.map((row) => [row.key, row.draft]));
        const words = Object.fromEntries(
          locales.map((code) => {
            const seed = engine.seed[code];
            const saved = mergePatch(seed, drafts.get(documentKey(code)) ?? {});
            return [code, { seed, saved, draft: saved }];
          }),
        ) as Record<Locale, Words>;
        setLoad({ status: "ready", words });
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [engine, attempt]);

  if (load.status !== "ready") {
    return load.status === "error" ? (
      <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
        <p className="text-fg">{content.gate.error}</p>
        <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
          <RotateCw className="size-4" aria-hidden />
          {content.gate.retry}
        </Button>
      </div>
    ) : (
      <p role="status" className="py-16 text-center text-muted">
        {t.loading}
      </p>
    );
  }

  const { words } = load;
  const current = words[locale];
  const draft = current.draft;
  const english = engine.seed.en;
  const problems = wordProblems(draft, english);
  const dirtyLocales = i18nConfig.locales.filter((code) => !same(words[code].draft, words[code].saved));
  const en = engine.names.en;
  const names = engine.names[locale];

  const setDraft = (next: RashifalTemplates) => setLoad({ status: "ready", words: { ...words, [locale]: { ...current, draft: next } } });

  const labelOf = (field: WordField): { label: string; hint?: string } => {
    const [first, second, third] = field.path;
    const index = typeof third === "number" ? third : -1;
    const house = (template: string) => ({ label: fillTemplate(template, { ordinal: en.ordinals[index] ?? "" }), hint: en.houseThemes[index] });
    if (first === "areas") return { label: `${labels.areas[second as LifeArea]} · ${w.fields.bands[third as "high" | "mid" | "low"]}` };
    if (second === "nakshatraNotes") return { label: en.nakshatras[index] ?? "" };
    if (second === "dayTips") return { label: en.weekdays[index] ?? "" };
    if (second === "opening") return house(w.fields.weekHouse);
    if (index >= 0) return house(w.fields.house);
    if (SINGLE.includes(second as Single)) return { label: w.fields[second as Single] };
    return { label: field.path.join(".") };
  };

  // What shows on the left: the picked group, or every sentence matching the search (in this language's words or the labels).
  const visible: { key: WordGroupKey; fields: readonly WordField[] }[] = search
    ? WORD_GROUPS.map((entry) => ({
        key: entry.key,
        fields: entry.fields.filter((field) => {
          const { label, hint } = labelOf(field);
          return [label, hint ?? "", ...textsOf(draft, field)].some((text) => text.toLowerCase().includes(search));
        }),
      })).filter((entry) => entry.fields.length > 0)
    : WORD_GROUPS.filter((entry) => entry.key === group);
  const found = visible.reduce((sum, entry) => sum + entry.fields.length, 0);

  const changedField = (field: WordField) => !same(getAt(draft, field.path), getAt(current.seed, field.path));

  // The preview: where the sentence with the cursor shows today (or tomorrow, this week, this month), else the picked reading.
  const compose = (period: RashifalPeriod, rashi: number, templates: RashifalTemplates) => engine.reading(period, engine.today, rashi, locale, templates);
  const spot = focus ? locateText(markText(draft, focus.path, focus.variant), compose, groupOf(focus.path)?.periods ?? []) : null;
  const shown = spot ? { period: spot.period, rashi: spot.rashi } : pick;
  const reading = spot?.reading ?? compose(pick.period, pick.rashi, draft);
  const focusedText = focus ? String(getAt(draft, focus.variant === undefined ? focus.path : [...focus.path, focus.variant]) ?? "") : "";
  const sample = (text: string) => {
    const values: Record<string, string> = {
      nakshatra: names.nakshatras[3] ?? "",
      note: draft.daily.nakshatraNotes[3] ?? "",
      days: formatList([names.weekdays[1] ?? "", names.weekdays[4] ?? ""], locale),
      day: formatDayMonth(engine.today, locale),
      ordinal: names.ordinals[4] ?? "",
      theme: names.houseThemes[4] ?? "",
      graha: names.grahas.jupiter.name,
      sign: names.rashis[3]?.name ?? "",
    };
    return text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
  };
  const where = spot ? fillTemplate(w.preview.where, { period: labels.periods[spot.period], rashi: en.rashis[spot.rashi]?.name ?? "" }) : null;

  const inlinePreview = (
    <m.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_OUT_SOFT }}
      className="mt-2 rounded-2xl bg-brand-gold/10 px-3.5 py-2.5 lg:hidden"
    >
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent-ink">
        <Eye className="size-3.5" aria-hidden />
        {where ?? w.preview.title}
      </p>
      {spot ? null : <p className="mt-1 text-xs text-muted">{w.preview.notShown}</p>}
      <p lang={locale} className="mt-1 text-sm leading-relaxed text-fg">
        {spot ? (spot.area ? spot.reading.areas[spot.area].text : spot.reading.paragraphs[spot.paragraph ?? 0]) : sample(focusedText)}
      </p>
    </m.div>
  );

  const showFirstProblem = (code: Locale) => {
    const list = wordProblems(words[code].draft, english);
    for (const entry of WORD_GROUPS) {
      const field = entry.fields.find((item) => fieldProblems(item, list, true));
      if (field) {
        setLocale(code);
        setQuery("");
        setGroup(entry.key);
        requestAnimationFrame(() => document.getElementById(`sentence-${wordKey(field.path)}`)?.scrollIntoView({ block: "center" }));
        return;
      }
    }
  };

  const save = async () => {
    setTried(true);
    const bad = dirtyLocales.find((code) => wordProblems(words[code].draft, english).size > 0);
    if (bad) {
      toast({ text: w.invalid, tone: "error" });
      showFirstProblem(bad);
      return;
    }
    setSaving(true);
    try {
      const next = { ...words };
      for (const code of dirtyLocales) {
        const entry = words[code];
        await saveDraft(documentKey(code), (diffPatch(entry.seed, entry.draft) as Record<string, unknown> | undefined) ?? {});
        next[code] = { ...entry, saved: entry.draft };
      }
      setLoad({ status: "ready", words: next });
      setTried(false);
      refreshPublish();
      toast({ text: w.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const discard = () =>
    setLoad({ status: "ready", words: Object.fromEntries(i18nConfig.locales.map((code) => [code, { ...words[code], draft: words[code].saved }])) as Record<Locale, Words> });

  const languages = content.booking.languages;
  const groupInfo = (key: WordGroupKey) => w.groups[key];
  const picked = WORD_GROUPS.find((entry) => entry.key === group);

  const fieldsOf = (fields: readonly WordField[]): ReactNode =>
    fields.map((field) => {
      const { label, hint } = labelOf(field);
      const focused = focus !== null && wordKey(focus.path) === wordKey(field.path) ? focus.variant : null;
      return (
        <SentenceField
          key={`${locale}:${wordKey(field.path)}`}
          field={field}
          label={label}
          hint={hint}
          texts={textsOf(draft, field)}
          changed={changedField(field)}
          required={field.variants ? [] : placeholdersOf(String(getAt(english, field.path) ?? ""))}
          problems={problems}
          tried={tried}
          focused={focused}
          locale={locale}
          labels={w}
          onFocus={(variant) => setFocus({ path: field.path, variant })}
          onChange={(texts) => setDraft(setAt(draft, field.path, field.variants ? texts : (texts[0] ?? "")))}
          onReset={() => setDraft(setAt(draft, field.path, getAt(current.seed, field.path)))}
          inlinePreview={inlinePreview}
        />
      );
    });

  const selectClass =
    "h-9 w-full cursor-pointer appearance-none rounded-full border border-border bg-bg pl-3 pr-8 text-sm text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 dark:[color-scheme:dark]";

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-muted">{w.intro}</p>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label={t.language}
          value={locale}
          onChange={setLocale}
          options={i18nConfig.locales.map((code) => ({ value: code, label: dirtyLocales.includes(code) ? `${languages[code]} •` : languages[code] }))}
        />
        <label className="relative min-w-0 flex-1 basis-64">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={w.search}
            aria-label={w.search}
            className="h-11 w-full rounded-full border border-border bg-surface pl-11 pr-4 text-base text-fg placeholder:text-muted/70 focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
          />
        </label>
      </div>

      {search ? null : (
        <div role="group" aria-label={w.groupsLabel} className="flex flex-wrap gap-2">
          {WORD_GROUPS.map((entry) => {
            const active = entry.key === group;
            const changed = entry.fields.filter(changedField).length;
            const broken = entry.fields.some((field) => fieldProblems(field, problems, tried));
            return (
              <button
                key={entry.key}
                type="button"
                aria-pressed={active}
                onClick={() => setGroup(entry.key)}
                className={cn(
                  "relative inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active ? "border-primary bg-primary text-on-primary" : "border-border bg-bg text-fg hover:border-accent-ink/50",
                )}
              >
                {groupInfo(entry.key).name}
                {changed > 0 ? (
                  <span className={cn("rounded-full px-1.5 text-[11px] font-bold tabular-nums", active ? "bg-on-primary/20" : "bg-brand-gold/20 text-accent-ink")}>{changed}</span>
                ) : null}
                {broken ? <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-rose-600 ring-2 ring-bg" aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={search ? `search:${locale}` : `${group}:${locale}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: EASE_OUT_SOFT }}
            className="min-w-0 space-y-3"
          >
            {search ? (
              found === 0 ? (
                <p className="rounded-3xl border border-dashed border-border px-5 py-12 text-center text-muted">{fillTemplate(w.noMatch, { query: query.trim() })}</p>
              ) : (
                <>
                  <p className="text-sm text-muted" aria-live="polite">
                    {fillTemplate(w.matches, { count: found })}
                  </p>
                  {visible.map((entry) => (
                    <section key={entry.key} className="space-y-3">
                      <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted">{groupInfo(entry.key).name}</h3>
                      {fieldsOf(entry.fields)}
                    </section>
                  ))}
                </>
              )
            ) : (
              <>
                <header className="rounded-2xl bg-subtle/60 px-4 py-3">
                  <h3 className="font-display text-lg font-semibold text-fg">{groupInfo(group).name}</h3>
                  <p className="mt-0.5 text-sm text-muted">{groupInfo(group).text}</p>
                  {picked?.fields.some((field) => field.variants) ? <p className="mt-1.5 text-xs text-muted">{w.wordings}</p> : null}
                </header>
                {fieldsOf(picked?.fields ?? [])}
              </>
            )}
          </m.div>
        </AnimatePresence>

        <aside className="hidden lg:sticky lg:top-8 lg:block">
          <div className="flex max-h-[calc(100vh-6rem)] flex-col rounded-3xl border border-border bg-surface">
            <div className="shrink-0 border-b border-border p-5 pb-4">
              <div className="flex items-start gap-2">
                <Eye className="mt-1 size-4 shrink-0 text-accent-ink" aria-hidden />
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold text-fg">{w.preview.title}</h3>
                  <p className="text-xs text-muted">{w.preview.text}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <span className="relative">
                  <select
                    aria-label={w.preview.period}
                    value={shown.period}
                    onChange={(event) => {
                      setFocus(null);
                      setPick({ ...shown, period: event.target.value as RashifalPeriod });
                    }}
                    className={selectClass}
                  >
                    {rashifalPeriods.map((period) => (
                      <option key={period} value={period}>
                        {labels.periods[period]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                </span>
                <span className="relative">
                  <select
                    aria-label={w.preview.rashi}
                    value={shown.rashi}
                    onChange={(event) => {
                      setFocus(null);
                      setPick({ ...shown, rashi: Number(event.target.value) });
                    }}
                    className={selectClass}
                  >
                    {en.rashis.map((rashi, index) => (
                      <option key={rashi.name} value={index}>
                        {rashi.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                </span>
              </div>
              <AnimatePresence initial={false}>
                {focus ? (
                  <m.p
                    key={where ?? "elsewhere"}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: EASE_OUT_SOFT }}
                    className={cn("mt-3 rounded-2xl px-3 py-2 text-xs", spot ? "bg-brand-gold/15 font-semibold text-accent-ink" : "bg-subtle text-muted")}
                  >
                    {where ?? w.preview.notShown}
                  </m.p>
                ) : null}
              </AnimatePresence>
              {focus && !spot ? (
                <p lang={locale} className="mt-2 max-h-40 overflow-y-auto rounded-xl bg-brand-gold/15 px-3 py-2 text-sm leading-relaxed text-fg ring-1 ring-brand-gold/50">
                  {sample(focusedText)}
                </p>
              ) : null}
            </div>
            <div ref={previewBox} className={cn("min-h-0 flex-1 overflow-y-auto p-5 pt-4 transition-opacity", focus && !spot && "opacity-50")}>
              <WordsPreview reading={reading} hit={spot ? { paragraph: spot.paragraph, area: spot.area } : null} locale={locale} labels={labels} scrollRoot={previewBox} />
            </div>
          </div>
        </aside>
      </div>

      <SaveBar open={dirtyLocales.length > 0} saving={saving} canSave onSave={save} onDiscard={discard} labels={content.common} />
    </div>
  );
}
