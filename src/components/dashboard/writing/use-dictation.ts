"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SPEECH_LANG, spokenText } from "@/lib/notes/dictation";
import type { SpeechRecognitionLike, WritingLanguage } from "@/types";

type Recogniser = new () => SpeechRecognitionLike;

const recogniser = (): Recogniser | null => {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: Recogniser; webkitSpeechRecognition?: Recogniser };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

const never = () => () => undefined;

/** Whether this browser can listen (Chrome, Edge and Safari can; Firefox can't). */
export const useCanListen = () => useSyncExternalStore(never, () => recogniser() !== null, () => false);

export type DictationState = "idle" | "listening" | "denied" | "failed";

/**
 * Voice typing: listens in a language until stopped, handing each finished
 * phrase (spoken punctuation applied) to `onText`, and showing what's being
 * heard meanwhile (`interim`). Chrome stops after a pause, so listening
 * starts again by itself until Stop; on Android one phrase is heard at a time
 * (its continuous mode repeats words).
 */
export function useDictation(onText: (text: string, language: WritingLanguage) => void) {
  const [state, setState] = useState<DictationState>("idle");
  const [interim, setInterim] = useState("");
  const [language, setLanguage] = useState<WritingLanguage | null>(null);
  const active = useRef<SpeechRecognitionLike | null>(null);
  const wanted = useRef(false);
  const handler = useRef(onText);

  useEffect(() => {
    handler.current = onText;
  });

  useEffect(
    () => () => {
      wanted.current = false;
      active.current?.abort();
    },
    [],
  );

  const stop = () => {
    wanted.current = false;
    active.current?.stop();
    active.current = null;
    setInterim("");
    setState("idle");
  };

  const start = (next: WritingLanguage) => {
    const Recognition = recogniser();
    if (!Recognition) return;
    if (active.current) {
      wanted.current = false;
      active.current.abort();
    }
    const listener = new Recognition();
    listener.lang = SPEECH_LANG[next];
    listener.interimResults = true;
    listener.continuous = !/Android/i.test(navigator.userAgent);
    listener.onresult = (event) => {
      let heard = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result) continue;
        if (result.isFinal) {
          const text = spokenText(result[0].transcript, next);
          if (text) handler.current(text, next);
        } else heard += result[0].transcript;
      }
      setInterim(heard);
    };
    listener.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        wanted.current = false;
        setState("denied");
      } else if (event.error === "audio-capture" || event.error === "network" || event.error === "language-not-supported") {
        wanted.current = false;
        setState("failed");
      }
      // "no-speech" and "aborted": listening goes on (it restarts when it ends).
    };
    listener.onend = () => {
      setInterim("");
      if (active.current !== listener) return;
      if (wanted.current) {
        try {
          listener.start();
          return;
        } catch {
          wanted.current = false;
        }
      }
      active.current = null;
      setState((current) => (current === "listening" ? "idle" : current));
    };
    active.current = listener;
    wanted.current = true;
    setLanguage(next);
    try {
      listener.start();
      setState("listening");
    } catch {
      active.current = null;
      wanted.current = false;
      setState("failed");
    }
  };

  return { state, interim, language, listening: state === "listening", start, stop };
}
