"use client";

import { Check, Plus, Undo2, X } from "lucide-react";
import { m } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { MAX_VARIANTS, MIN_VARIANTS, placeholdersOf, wordKey, type WordField, type WordProblem } from "@/lib/dashboard/rashifal-words";
import { fillTemplate, formatList } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { SmartText } from "../writing/SmartText";

type Labels = DashboardContent["rashifal"]["words"];

type SentenceFieldProps = {
  field: WordField;
  label: string;
  hint?: string;
  /** The field's texts now (one, or its wordings). */
  texts: string[];
  /** Whether it differs from the repo's original. */
  changed: boolean;
  /** Placeholders it must keep. */
  required: readonly string[];
  problems: Map<string, WordProblem>;
  /** Show "write something" problems too (after a save was tried). */
  tried: boolean;
  /** Which of its texts has the cursor (`undefined` for a single text), or null. */
  focused: number | undefined | null;
  locale: Locale;
  labels: Labels;
  onFocus: (variant: number | undefined) => void;
  onChange: (texts: string[]) => void;
  onReset: () => void;
  /** Under the text with the cursor on phones: how it reads in a reading. */
  inlinePreview?: ReactNode;
};

const areaClass =
  "w-full resize-y rounded-2xl border border-border bg-bg px-3.5 py-2.5 text-base leading-relaxed text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-600 sm:text-sm dark:aria-[invalid=true]:border-rose-400";

/** Rows that fit the text without a scrollbar (roughly), 2 to 8. */
const rowsFor = (text: string) => Math.min(8, Math.max(2, Math.ceil(text.length / 64) + (text.includes("\n") ? 1 : 0)));

/**
 * One sentence of the Rashifal library: a text, or its wordings (add and
 * remove, two at least). Placeholders the reading fills in show as chips —
 * ticked when the text has them, tap to put a missing one back where the
 * cursor is. A changed sentence can go back to the original.
 */
export function SentenceField({ field, label, hint, texts, changed, required, problems, tried, focused, locale, labels, onFocus, onChange, onReset, inlinePreview }: SentenceFieldProps) {
  const areas = useRef<(HTMLTextAreaElement | null)[]>([]);
  const lastVariant = useRef<number>(0);
  // Only wordings added after the field first shows fade in.
  const [shownAtFirst] = useState(texts.length);

  const problemText = (problem: WordProblem | undefined): string | null => {
    if (!problem || (problem.kind === "empty" && !tried)) return null;
    if (problem.kind === "missing" || problem.kind === "unknown") {
      return fillTemplate(labels.problems[problem.kind], { names: formatList(problem.names.map((name) => `{${name}}`), "en") });
    }
    return labels.problems[problem.kind];
  };

  const setText = (index: number, text: string) => onChange(texts.map((item, at) => (at === index ? text : item)));

  const insert = (name: string) => {
    const index = field.variants ? lastVariant.current : 0;
    const element = areas.current[index];
    const text = texts[index] ?? "";
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    // A space on either side unless there's one already (or the text starts or ends there).
    const before = start > 0 && !/\s/.test(text[start - 1] ?? "") ? " " : "";
    const after = end < text.length && !/[\s.,;:!?)]/.test(text[end] ?? "") ? " " : "";
    const token = `${before}{${name}}${after}`;
    setText(index, `${text.slice(0, start)}${token}${text.slice(end)}`);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const isFocused = focused !== null;
  const used = placeholdersOf(texts.join(" "));
  const id = wordKey(field.path);

  return (
    <div
      id={`sentence-${id}`}
      className={cn(
        "scroll-mt-24 rounded-2xl border p-4 transition-colors duration-200",
        isFocused ? "border-accent-ink/50 bg-surface shadow-sm" : "border-border bg-surface",
      )}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
            {label}
            {changed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                <span className="size-1.5 rounded-full bg-brand-gold" aria-hidden />
                {labels.changed}
              </span>
            ) : null}
          </p>
          {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        </div>
        {changed ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Undo2 className="size-3.5" aria-hidden />
            {labels.original}
          </button>
        ) : null}
      </div>

      {field.variants ? (
        <ol className="mt-3 space-y-2">
          {texts.map((text, index) => {
              const problem = problemText(problems.get(wordKey(field.path, index)));
              return (
                // Wordings have no ids of their own; a new one (added at the end) fades in.
                <m.li key={index} initial={index >= shownAtFirst ? { opacity: 0, y: -6 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: EASE_OUT_SOFT }} className="flex items-start gap-2">
                  <span className="mt-2.5 grid size-6 shrink-0 place-items-center rounded-full bg-subtle text-[11px] font-bold tabular-nums text-muted" aria-hidden>
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <SmartText
                      fieldRef={(element) => {
                        areas.current[index] = element as HTMLTextAreaElement | null;
                      }}
                      value={text}
                      onChange={(next) => setText(index, next)}
                      language={locale}
                      rows={rowsFor(text)}
                      aria-label={`${label}: ${fillTemplate(labels.wording, { number: index + 1 })}`}
                      aria-invalid={problem ? true : undefined}
                      onFocus={() => {
                        lastVariant.current = index;
                        onFocus(index);
                      }}
                      className={cn(areaClass, focused === index && "border-accent-ink/60")}
                    />
                    {problem ? <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{problem}</span> : null}
                    {focused === index ? inlinePreview : null}
                  </span>
                  {texts.length > MIN_VARIANTS ? (
                    <button
                      type="button"
                      onClick={() => onChange(texts.filter((_, at) => at !== index))}
                      aria-label={`${label}: ${fillTemplate(labels.removeWording, { number: index + 1 })}`}
                      className="mt-1.5 grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  ) : null}
                </m.li>
              );
            })}
          {texts.length < MAX_VARIANTS ? (
            <li>
              <button
                type="button"
                onClick={() => {
                  onChange([...texts, ""]);
                  lastVariant.current = texts.length;
                  requestAnimationFrame(() => areas.current[texts.length]?.focus());
                }}
                className="ml-8 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Plus className="size-4" aria-hidden />
                {labels.addWording}
              </button>
            </li>
          ) : null}
        </ol>
      ) : (
        <div className="mt-3">
          <SmartText
            fieldRef={(element) => {
              areas.current[0] = element as HTMLTextAreaElement | null;
            }}
            value={texts[0] ?? ""}
            onChange={(next) => setText(0, next)}
            language={locale}
            rows={rowsFor(texts[0] ?? "")}
            aria-label={label}
            aria-invalid={problemText(problems.get(id)) ? true : undefined}
            onFocus={() => onFocus(undefined)}
            className={cn(areaClass, isFocused && "border-accent-ink/60")}
          />
          {problemText(problems.get(id)) ? <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{problemText(problems.get(id))}</span> : null}
        </div>
      )}

      {required.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs font-medium text-muted">{labels.fills}</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {required.map((name) => {
              const present = used.includes(name);
              const meaning = labels.placeholders[name];
              const chip = (
                <>
                  {present ? <Check className="size-3 shrink-0" aria-hidden /> : <Plus className="size-3 shrink-0" aria-hidden />}
                  <code className="font-mono text-[11px] font-semibold">{`{${name}}`}</code>
                  {meaning ? <span className="text-[11px] font-normal opacity-80">{meaning}</span> : null}
                </>
              );
              return (
                <li key={name}>
                  {present ? (
                    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600/10 px-2.5 text-emerald-800 dark:text-emerald-200">{chip}</span>
                  ) : (
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => insert(name)}
                      aria-label={fillTemplate(labels.insert, { name: `{${name}}` })}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-rose-600/50 bg-rose-600/[0.06] px-2.5 text-rose-800 transition-colors hover:bg-rose-600/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-rose-200"
                    >
                      {chip}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {!field.variants && isFocused ? inlinePreview : null}
    </div>
  );
}
