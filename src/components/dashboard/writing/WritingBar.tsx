"use client";

import { Languages, Mic, Square } from "lucide-react";
import type { ReactNode } from "react";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { WritingLanguage } from "@/types";
import { useDashboard } from "../DashboardShell";
import type { Writing } from "./use-writing";

const LANGUAGES: WritingLanguage[] = ["en", "hi", "mr"];

const chip =
  "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3 sm:text-sm";

/** Buttons in the bar keep the cursor in the field (a press doesn't take the focus). */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/**
 * The writing help under a text field: the language (when the field lets it
 * change), English letters to Hindi or Marathi, the mic, then spellings for
 * the word being typed (or the word just changed) and what's being heard.
 */
export function WritingBar({
  writing,
  onLanguage,
  onPick,
  onRepick,
  tools,
}: {
  writing: Writing;
  /** Shows the language chooser. */
  onLanguage?: (language: WritingLanguage) => void;
  /** A spelling for the word being typed. */
  onPick: (option: string) => void;
  /** Another spelling for the word just changed (its English to undo). */
  onRepick: (option: string) => void;
  /** More buttons at the start of the bar (the notes editor's formatting). */
  tools?: ReactNode;
}) {
  const { content } = useDashboard();
  const w = content.writing;
  const { language, voice, typing, changed } = writing;
  const name = w.languages[language];

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {tools}
        {onLanguage ? (
          <div role="radiogroup" aria-label={w.language} className="inline-flex shrink-0 rounded-full bg-subtle p-0.5">
            {LANGUAGES.map((code) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={language === code}
                aria-label={w.languages[code]}
                title={w.languages[code]}
                onMouseDown={keepFocus}
                onClick={() => onLanguage(code)}
                className={cn(
                  "h-7 rounded-full px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  language === code ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                {w.short[code]}
              </button>
            ))}
          </div>
        ) : null}
        {language !== "en" ? (
          <button
            type="button"
            aria-pressed={writing.lettersOn}
            title={fillTemplate(w.lettersHint, { language: name })}
            onMouseDown={keepFocus}
            onClick={writing.toggleLetters}
            className={cn(
              chip,
              "text-xs font-semibold",
              writing.lettersOn ? "border-accent-ink/40 bg-accent/15 text-accent-ink" : "border-border bg-surface text-muted hover:text-fg",
            )}
          >
            <Languages className="size-3.5" aria-hidden />
            {fillTemplate(w.letters, { language: name })}
          </button>
        ) : null}
        {writing.canListen ? (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={writing.listen}
            aria-pressed={voice.listening}
            aria-label={voice.listening ? w.stop : fillTemplate(w.speakLabel, { language: name })}
            className={cn(
              chip,
              "ml-auto font-semibold",
              voice.listening ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-700" : "border-border bg-surface text-fg hover:border-accent-ink/50",
            )}
          >
            {voice.listening ? (
              <span className="relative grid size-3.5 place-items-center" aria-hidden>
                <span className="absolute inset-0 rounded-full bg-white/60 motion-safe:animate-ping" />
                <Square className="relative size-2.5 fill-current" />
              </span>
            ) : (
              <Mic className="size-4 text-accent-ink" aria-hidden />
            )}
            {voice.listening ? w.stop : w.speak}
          </button>
        ) : null}
      </div>

      {typing || changed ? (
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" lang={language}>
          {typing ? (
            <>
              {typing.options.map((option, index) => (
                <button
                  key={option}
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => onPick(option)}
                  className={cn(chip, index === 0 ? "border-accent-ink/50 bg-accent/15 font-semibold text-fg" : "border-border bg-surface text-fg hover:border-accent-ink/50")}
                >
                  {option}
                </button>
              ))}
              <button type="button" onMouseDown={keepFocus} onClick={writing.keepEnglish} className={cn(chip, "border-dashed border-border text-muted hover:text-fg")}>
                {fillTemplate(w.keep, { word: typing.word })}
              </button>
            </>
          ) : changed ? (
            <>
              <span className="shrink-0 text-xs text-muted">{fillTemplate(w.changed, { word: changed.original })}</span>
              {changed.options
                .filter((option) => option !== changed.chosen)
                .slice(0, 4)
                .map((option) => (
                  <button key={option} type="button" onMouseDown={keepFocus} onClick={() => onRepick(option)} className={cn(chip, "border-border bg-surface text-fg hover:border-accent-ink/50")}>
                    {option}
                  </button>
                ))}
              <button type="button" onMouseDown={keepFocus} onClick={() => onRepick(changed.original)} className={cn(chip, "border-dashed border-border text-muted hover:text-fg")}>
                {fillTemplate(w.keep, { word: changed.original })}
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <p aria-live="polite" className="min-h-0 text-xs empty:hidden">
        {voice.listening ? (
          <span className="flex flex-wrap items-baseline gap-x-2 text-muted">
            <span className="font-semibold text-rose-700 dark:text-rose-300">{fillTemplate(w.listening, { language: w.languages[voice.language ?? language] })}</span>
            {voice.interim ? <span lang={voice.language ?? language} className="italic text-fg">{voice.interim}</span> : <span>{w.voiceTip}</span>}
          </span>
        ) : voice.state === "denied" ? (
          <span className="text-rose-700 dark:text-rose-300">{w.denied}</span>
        ) : voice.state === "failed" ? (
          <span className="text-rose-700 dark:text-rose-300">{w.failed}</span>
        ) : null}
      </p>
    </div>
  );
}
