"use client";

import { AnimatePresence, m } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { joinDictated } from "@/lib/notes/dictation";
import { findNear, latinWordBefore } from "@/lib/notes/transliterate";
import type { WritingLanguage } from "@/types";
import { useWriting, WORD_END } from "./use-writing";
import { WritingBar } from "./WritingBar";

type Field = HTMLTextAreaElement | HTMLInputElement;

type SmartTextProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "lang"> & {
  value: string;
  onChange: (value: string) => void;
  /** The words' language: Hindi and Marathi can be typed with English letters. */
  language: WritingLanguage;
  /** One line (an input) instead of a textarea. */
  single?: boolean;
  /** The field itself, for the parent to focus or scroll. */
  fieldRef?: (node: Field | null) => void;
};

/**
 * A dashboard text field with the writing help (`WritingBar`) under it while
 * it's in use: voice typing at the cursor, and English letters turned into
 * Hindi or Marathi as each word ends. The bar hides again when the field is
 * left, so long forms stay calm.
 */
export function SmartText({ value, onChange, language, single, fieldRef, onKeyDown, onFocus, onBlur, rows, ...rest }: SmartTextProps) {
  const field = useRef<Field | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(value);
  const caretAfter = useRef<number | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  // Put the cursor back after a change made here (the value comes back through the parent).
  useLayoutEffect(() => {
    if (caretAfter.current === null || !field.current) return;
    field.current.setSelectionRange(caretAfter.current, caretAfter.current);
    caretAfter.current = null;
  });

  // Auto-size multi-line textareas to their wrapped content so bullets and blurbs never clip vertically.
  useLayoutEffect(() => {
    const node = field.current;
    if (single || !(node instanceof HTMLTextAreaElement)) return;
    const fit = () => {
      node.style.height = "auto";
      node.style.height = `${node.scrollHeight + 2}px`;
    };
    fit();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [value, language, single]);

  /** Replaces `start…end` with `text`; the cursor stays where it was (moved by the change) unless `caret` says. */
  const replace = (start: number, end: number, text: string, caret?: number) => {
    const current = latest.current;
    const next = current.slice(0, start) + text + current.slice(end);
    const at = field.current?.selectionStart ?? next.length;
    caretAfter.current = caret ?? (at >= end ? at + text.length - (end - start) : at);
    latest.current = next;
    onChange(next);
  };

  const writing = useWriting(language, (spoken, heardIn) => {
    const start = field.current?.selectionStart ?? latest.current.length;
    const end = field.current?.selectionEnd ?? start;
    const piece = joinDictated(single ? spoken.replace(/\s*\n+\s*/g, " ") : spoken, latest.current.slice(0, start), heardIn);
    replace(start, end, piece, start + piece.length);
  });

  /** A word ended near `start`: change it to its best spelling (if it's still there). */
  const convert = (start: number, word: string) => {
    void writing.spell(word).then((options) => {
      const best = options?.[0];
      const at = findNear(latest.current, word, start);
      if (!best || at === null) return;
      replace(at, at + word.length, best);
      writing.setChanged({ start: at, original: word, chosen: best, options: options ?? [] });
    });
  };

  const change = (event: ChangeEvent<Field>) => {
    const next = event.target.value;
    const caret = event.target.selectionStart ?? next.length;
    const typedOne = next.length === latest.current.length + 1;
    latest.current = next;
    onChange(next);
    if (writing.letters && typedOne && caret > 0 && WORD_END.test(next[caret - 1] ?? "")) {
      const found = latinWordBefore(next, caret - 1);
      if (found) convert(found.start, found.word);
    }
    writing.look(latinWordBefore(next, caret)?.word ?? null);
  };

  const keyDown = (event: KeyboardEvent<Field>) => {
    onKeyDown?.(event as KeyboardEvent<HTMLTextAreaElement>);
    if (event.key === "Escape" && writing.typing) {
      event.preventDefault();
      event.stopPropagation();
      writing.keepEnglish();
    }
  };

  const pick = (option: string) => {
    const caret = field.current?.selectionStart ?? latest.current.length;
    const found = latinWordBefore(latest.current, caret);
    if (!found) return;
    replace(found.start, caret, `${option} `, found.start + option.length + 1);
    writing.setTyping(null);
    field.current?.focus();
  };

  const repick = (option: string) => {
    const last = writing.changed;
    const at = last ? findNear(latest.current, last.chosen, last.start) : null;
    if (!last || at === null) return writing.setChanged(null);
    replace(at, at + last.chosen.length, option);
    writing.setChanged(option === last.original ? null : { ...last, start: at, chosen: option });
    field.current?.focus();
  };

  // The bar stays while the field (or the bar) has the focus, while listening, and while there are spellings to pick.
  const leave = (event: FocusEvent<HTMLDivElement>) => {
    if (box.current?.contains(event.relatedTarget as Node | null)) return;
    setActive(false);
    writing.setTyping(null);
  };
  const shown = active || writing.voice.listening || writing.voice.state === "denied" || writing.voice.state === "failed";

  const shared = {
    ref: (node: Field | null) => {
      field.current = node;
      fieldRef?.(node);
    },
    value,
    lang: language,
    onChange: change,
    onKeyDown: keyDown,
    onFocus: (event: FocusEvent<Field>) => onFocus?.(event as FocusEvent<HTMLTextAreaElement>),
    onBlur: (event: FocusEvent<Field>) => onBlur?.(event as FocusEvent<HTMLTextAreaElement>),
  };

  return (
    <div ref={box} onFocus={() => setActive(true)} onBlur={leave}>
      {single ? <input {...(rest as InputHTMLAttributes<HTMLInputElement>)} {...shared} type="text" /> : <textarea {...rest} {...shared} rows={rows} />}
      <AnimatePresence initial={false}>
        {shown ? (
          <m.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.2, ease: EASE_OUT_SOFT }}
            className="pt-1.5"
          >
            <WritingBar writing={writing} onPick={pick} onRepick={repick} />
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
