"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { clearHash, hashParams, readBirth, replaceHash, writeBirth } from "@/lib/astro/birth-link";
import type { FreeTool } from "@/lib/insights/journey";
import { trackTool } from "@/lib/insights/tracker";
import type { BirthDetails, Kundli } from "@/types";
import { completeBirth, type BirthDraft } from "./BirthFields";
import { SAVED_KEYS, SELF, useSavedDrafts } from "./use-saved-drafts";

/** A chart and when it was calculated (marks the running dasha). */
export type BirthResult = { kundli: Kundli; at: Date };

/** Respect "reduce motion" when scrolling between the form and the results. */
export const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/**
 * Shared state of the one-person tools (Kundli, Manglik): the form, the
 * calculation (engine loaded on first use), the URL hash that makes results
 * shareable, and opening a shared link straight into its result. The form is
 * remembered on this device (one entry shared by Kundli, Manglik and the
 * Quick Kundli card), so a returning visitor finds their details filled in.
 * Each result is noted for Insights as `tool` used (never the details).
 */
export const useBirthTool = (errorMessage: string, tool: FreeTool) => {
  const saved = useSavedDrafts(SAVED_KEYS.self, SELF);
  const draft = saved.drafts.self;
  const setDraft = (value: BirthDraft) => saved.edit("self", value);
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
      trackTool(tool, "used");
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

  // A shared link opens straight into its result (shown, not saved over the visitor's own details); otherwise the saved details fill the form.
  const restore = useEffectEvent(() => {
    const birth = readBirth(hashParams());
    if (!birth) {
      saved.restore();
      return;
    }
    saved.show({ self: birth });
    void calculate(birth);
  });
  // Next frame rather than during the effect, so the page settles before the result renders.
  useEffect(() => {
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, []);

  const submit = () => {
    const birth = completeBirth(draft);
    setShowErrors(true);
    if (birth) void calculate(birth);
  };

  const editDetails = () => formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });

  /** "Clear details": empties the form, hides the result and forgets the saved details and the link. */
  const clearDetails = () => {
    saved.clear();
    setResult(null);
    setShowErrors(false);
    setError(null);
    clearHash();
  };

  return {
    draft,
    setDraft,
    result,
    busy,
    error,
    showErrors,
    submit,
    editDetails,
    clearDetails,
    restored: saved.restored,
    hasDetails: saved.hasDetails,
    formRef,
    resultsRef,
  };
};
