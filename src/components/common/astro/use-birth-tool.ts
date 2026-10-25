"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { hashParams, readBirth, replaceHash, writeBirth } from "@/lib/astro/birth-link";
import type { BirthDetails, Kundli } from "@/types";
import { completeBirth, emptyBirth, type BirthDraft } from "./BirthFields";

/** A chart and when it was calculated (marks the running dasha). */
export type BirthResult = { kundli: Kundli; at: Date };

/** Respect "reduce motion" when scrolling between the form and the results. */
export const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/**
 * Shared state of the one-person tools (Kundli, Manglik): the form, the
 * calculation (engine loaded on first use), the URL hash that makes results
 * shareable, and opening a shared link straight into its result.
 */
export const useBirthTool = (errorMessage: string) => {
  const [draft, setDraft] = useState<BirthDraft>(emptyBirth);
  const [result, setResult] = useState<BirthResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const calculate = async (birth: BirthDetails) => {
    setBusy(true);
    setError(null);
    try {
      const { calculateKundli } = await import("@/lib/astro/kundli");
      setResult({ kundli: calculateKundli(birth), at: new Date() });
      const params = new URLSearchParams();
      writeBirth(params, birth);
      replaceHash(params);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }));
    } catch {
      setError(errorMessage);
    } finally {
      setBusy(false);
    }
  };

  const openFromLink = useEffectEvent(() => {
    const birth = readBirth(hashParams());
    if (!birth) return;
    setDraft(birth);
    void calculate(birth);
  });
  // Next frame rather than during the effect, so the page settles before the result renders.
  useEffect(() => {
    const frame = requestAnimationFrame(() => openFromLink());
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = () => {
    const birth = completeBirth(draft);
    setShowErrors(true);
    if (birth) void calculate(birth);
  };

  const editDetails = () => formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });

  return { draft, setDraft, result, busy, error, showErrors, submit, editDetails, formRef, resultsRef };
};
