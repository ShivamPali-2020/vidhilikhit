"use client";

import { ArrowRight, BookmarkCheck, BookmarkPlus, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClasses } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { saveKundli } from "@/lib/account/account-data";
import { localizedHref } from "@/lib/i18n/paths";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import type { BirthDetails, Locale, UiDictionary } from "@/types";

type SaveKundliCardProps = {
  birth: BirthDetails;
  /** Name for the saved chart (the person's name, or the date). */
  label: string;
  labels: UiDictionary["tools"]["save"];
  /** The tool's "book a reading" call to action, reused for the gentle post-save nudge. */
  book: { label: string; href: string };
  locale: Locale;
};

/**
 * The focus-pulling "Keep your kundli" card under a fresh chart (the result's
 * highest-intent moment). It sells saving - not an account - so creating one is
 * just how the chart gets kept: signed out, the visitor goes to sign in
 * (Google or a one-time email code) and comes straight back to this chart,
 * ready to tap again; signed in, it saves at once. Once saved it reassures and
 * softly points to a personal reading. A gentle shimmer draws the eye, and is
 * dropped for anyone who prefers less motion. supabase-js loads only on tap.
 */
export function SaveKundliCard({ birth, label, labels, book, locale }: SaveKundliCardProps) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");

  const save = async () => {
    setState("busy");
    try {
      const { data } = await (await getSupabase()).auth.getSession();
      if (!data.session) {
        const next = `${window.location.pathname}${window.location.hash}`;
        router.push(`${localizedHref(locale, "/account/")}?next=${encodeURIComponent(next)}`);
        return;
      }
      await saveKundli(label, birth);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  if (state === "saved") {
    return (
      <m.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden rounded-3xl border border-emerald-600/30 bg-emerald-50/60 p-5 dark:bg-emerald-500/10 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
            <BookmarkCheck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold text-fg">{labels.savedTitle}</p>
            <p className="mt-0.5 text-sm text-muted">{labels.savedText}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <LocalizedLink href="/account/" locale={locale} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline">
                <BookmarkCheck className="size-4" aria-hidden />
                {labels.viewSaved}
              </LocalizedLink>
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                {labels.bookLead}
                <LocalizedLink href={book.href} locale={locale} className="inline-flex items-center gap-1 font-semibold text-accent-ink hover:underline">
                  {book.label}
                  <ArrowRight className="size-4" aria-hidden />
                </LocalizedLink>
              </span>
            </div>
          </div>
        </div>
      </m.div>
    );
  }

  return (
    <m.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-3xl border border-accent-ink/25 bg-gradient-to-br from-accent/[0.12] via-surface to-surface p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-indigo text-brand-gold">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold text-fg">{labels.title}</p>
            <p className="mt-0.5 max-w-prose text-sm text-muted">{labels.text}</p>
          </div>
        </div>
        <div className="shrink-0 sm:text-right">
          <button
            type="button"
            onClick={save}
            disabled={state === "busy"}
            className={cn(buttonClasses(), "relative w-full overflow-hidden sm:w-auto")}
          >
            {!reduce && state === "idle" ? (
              <m.span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                animate={{ x: ["0%", "400%"] }}
                transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
              />
            ) : null}
            <span className="relative inline-flex items-center gap-2">
              {state === "busy" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <BookmarkPlus className="size-4" aria-hidden />}
              {state === "busy" ? labels.saving : labels.cta}
            </span>
          </button>
        </div>
      </div>
      <p className="mt-4 inline-flex items-center gap-1.5 border-t border-border/60 pt-3 text-xs text-muted">
        <ShieldCheck className="size-3.5 shrink-0 text-accent-ink" aria-hidden />
        {labels.reassure}
      </p>
      {state === "error" ? (
        <p role="status" className="mt-2 text-sm text-red-700 dark:text-red-300">
          {labels.error}
        </p>
      ) : null}
    </m.div>
  );
}
