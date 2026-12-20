"use client";

import { Mars, MoonStar } from "lucide-react";
import { m } from "motion/react";
import type { ReactNode } from "react";
import type { ToolLabels } from "@/components/common/astro/kundli-view";
import { moonNote, VERDICT_ICONS } from "@/components/common/astro/ManglikCard";
import { BirthChips, NightBand } from "@/components/common/astro/NightBand";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Kundli, Locale, ManglikResult } from "@/types";

type ManglikBandProps = {
  kundli: Kundli;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** A quiet "Ask Siddhesh" nudge under the verdict (`AskLink`, dark tone), when Mars is in a Manglik house. */
  ask?: ReactNode;
};

/** Verdict colours on the indigo band: green for no dosha, gold for mild, rose for Manglik. */
const TONES: Record<ManglikResult["level"], { badge: string; text: string }> = {
  none: { badge: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30", text: "text-emerald-300" },
  cancelled: { badge: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30", text: "text-emerald-300" },
  mild: { badge: "bg-brand-gold/15 text-brand-gold ring-brand-gold/30", text: "text-brand-gold" },
  strong: { badge: "bg-rose-400/15 text-rose-300 ring-rose-300/30", text: "text-rose-300" },
};

/**
 * The headline of a Manglik check, on a night-sky band: the birth details,
 * a Mars badge in the verdict's colour, the verdict and what it means, and
 * - when it applies - why apps that count from the Moon may say otherwise.
 */
export function ManglikBand({ kundli, names, labels, locale, ask }: ManglikBandProps) {
  const result = kundli.manglik;
  const tone = TONES[result.level];
  const Icon = VERDICT_ICONS[result.level];
  const moon = moonNote(result, labels.manglik, names);

  return (
    <NightBand>
      <BirthChips birth={kundli.birth} labels={labels.form} locale={locale} className="justify-center" />
      <div className="mt-8 flex flex-col items-center text-center">
        <m.span
          initial={{ scale: 0.5, opacity: 0, rotate: -30 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.2 }}
          className={cn("grid size-20 place-items-center rounded-full ring-1 ring-offset-8 ring-offset-brand-indigo md:size-24", tone.badge)}
        >
          <Mars className="size-9 md:size-10" aria-hidden />
        </m.span>
        <p className="mt-6 text-sm text-brand-lavender">{labels.manglik.title}</p>
        <p className={cn("mt-1 flex items-center gap-2 font-display text-3xl font-semibold leading-tight md:text-4xl", tone.text)}>
          <Icon className="size-7 shrink-0" aria-hidden />
          {labels.manglik.levels[result.level]}
        </p>
        <p className="mx-auto mt-4 max-w-xl text-pretty leading-relaxed text-brand-ivory/90">
          {labels.manglik.summaries[result.level]}
        </p>
        {moon ? (
          <p className="mx-auto mt-5 flex max-w-xl gap-2.5 rounded-2xl bg-brand-ivory/[0.06] px-4 py-3 text-left text-sm leading-relaxed text-brand-lavender ring-1 ring-brand-ivory/10">
            <MoonStar className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden />
            {moon}
          </p>
        ) : null}
        {ask ? <div className="mt-5">{ask}</div> : null}
      </div>
    </NightBand>
  );
}
