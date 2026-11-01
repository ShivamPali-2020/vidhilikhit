"use client";

import { useEffect, useRef, useState } from "react";
import { suggestionsFor } from "@/lib/notes/transliterate";
import type { WritingLanguage } from "@/types";
import { useCanListen, useDictation } from "./use-dictation";

/** The English-letter word being typed and its Devanagari spellings. */
export type Typing = { word: string; options: string[] };

/** A word just changed to Devanagari: another spelling, or the English, can still be picked. */
export type Changed = { start: number; original: string; chosen: string; options: string[] };

/** What ends a word (then it's changed to Devanagari). */
export const WORD_END = /[\s,.;:?!।)]/;

const LETTERS_KEY = "vl-type-letters";

/** Whether English letters turn into Hindi or Marathi (on unless switched off on this device). */
const lettersPreference = (): boolean => {
  try {
    return typeof window === "undefined" || window.localStorage.getItem(LETTERS_KEY) !== "off";
  } catch {
    return true;
  }
};

/**
 * Writing help for one text field in the dashboard: voice typing, and for
 * Hindi and Marathi, English letters turned into Devanagari as each word ends
 * (spellings offered while it's typed, and the last change can be undone or
 * re-spelt). The field applies the edits; this keeps the state.
 */
export function useWriting(language: WritingLanguage, onDictated: (text: string, language: WritingLanguage) => void) {
  const [lettersOn, setLettersOn] = useState(lettersPreference);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [changed, setChanged] = useState<Changed | null>(null);
  const timer = useRef(0);
  const skip = useRef<string | null>(null);
  const voice = useDictation(onDictated);
  const canListen = useCanListen();
  const letters = lettersOn && language !== "en";

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const toggleLetters = () => {
    const next = !lettersOn;
    setLettersOn(next);
    setTyping(null);
    try {
      window.localStorage.setItem(LETTERS_KEY, next ? "on" : "off");
    } catch {
      // Remembered for this page only.
    }
  };

  /** After an edit: the English word before the cursor (spellings are fetched for it). */
  const look = (word: string | null) => {
    window.clearTimeout(timer.current);
    if (!letters || !word || word === skip.current) {
      setTyping(null);
      return;
    }
    setChanged(null);
    setTyping((current) => (current?.word === word ? current : { word, options: current && word.startsWith(current.word) ? current.options : [] }));
    timer.current = window.setTimeout(() => {
      void suggestionsFor(word, language).then((options) => setTyping((current) => (current?.word === word ? { word, options } : current)));
    }, 120);
  };

  /** A word ended: its spellings, best first, or null to leave it as typed. */
  const spell = async (word: string): Promise<string[] | null> => {
    if (!letters) return null;
    if (word === skip.current) {
      skip.current = null;
      setTyping(null);
      return null;
    }
    const options = typing?.word === word && typing.options.length > 0 ? typing.options : await suggestionsFor(word, language);
    setTyping(null);
    return options.length > 0 ? options : null;
  };

  /** Esc: the word being typed stays in English. */
  const keepEnglish = () => {
    if (typing) skip.current = typing.word;
    setTyping(null);
  };

  const listen = () => (voice.listening ? voice.stop() : voice.start(language));

  return { language, letters, lettersOn, toggleLetters, typing, setTyping, changed, setChanged, look, spell, keepEnglish, voice, canListen, listen };
}

export type Writing = ReturnType<typeof useWriting>;
