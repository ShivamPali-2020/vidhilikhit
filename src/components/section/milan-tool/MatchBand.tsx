"use client";

import { m, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import type { ToolLabels } from "@/components/common/astro/kundli-view";
import { NightBand } from "@/components/common/astro/NightBand";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { astroConfig } from "@/config/astro.config";
import { grahaOf } from "@/lib/astro/zodiac";
import { fillTemplate, formatClockTime, formatLongDate } from "@/lib/format";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Kundli, Locale, MilanResult } from "@/types";
import { PERSON_COLOURS, type Person } from "./people";
import { ScoreRing } from "./ScoreRing";

type MatchBandProps = {
  people: Record<Person, Kundli>;
  milan: MilanResult;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** A quiet "Ask Siddhesh" nudge under the verdict (`AskLink`, dark tone), worded for the score. */
  ask?: ReactNode;
};

/** Verdict pill colours on the indigo band. */
const VERDICT_TONES: Record<MilanResult["verdict"], string> = {
  excellent: "bg-emerald-400/15 text-emerald-300 ring-emerald-300/30",
  good: "bg-brand-gold/15 text-brand-gold ring-brand-gold/30",
  average: "bg-amber-300/15 text-amber-200 ring-amber-200/30",
  low: "bg-rose-400/15 text-rose-300 ring-rose-300/30",
};

type PersonCardProps = {
  person: Person;
  kundli: Kundli;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  className?: string;
};

/** One partner: initial, name, Moon sign and star, and the birth details the match was made from. */
function PersonCard({ person, kundli, names, labels, locale, className }: PersonCardProps) {
  const moon = grahaOf(kundli.planets, "moon");
  const name = kundli.birth.name.trim();
  const display = name || labels.form[person];
  return (
    <div className={cn("flex min-w-0 flex-col items-center text-center", className)}>
      <span
        aria-hidden
        className={cn(
          "grid size-14 place-items-center rounded-full font-display text-2xl font-bold ring-4 ring-brand-ivory/10 md:size-16",
          PERSON_COLOURS[person].avatar,
        )}
      >
        {Array.from(display)[0]?.toUpperCase()}
      </span>
      <p className="mt-3 max-w-full break-words font-display text-lg font-semibold leading-tight text-brand-ivory md:text-xl">
        {display}
      </p>
      {name ? <p className="mt-0.5 text-xs text-brand-lavender">{labels.form[person]}</p> : null}
      <p className="mt-4 text-[0.7rem] font-medium uppercase tracking-wider text-brand-lavender/80">
        {labels.milan.details}
      </p>
      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-brand-ivory/10 px-3 py-1 text-sm font-medium text-brand-ivory">
        <RashiGlyph rashi={moon.rashi} className="size-4 shrink-0 text-brand-gold" />
        {at(names.rashis, moon.rashi).name}
      </p>
      <p className="mt-1 text-sm text-brand-ivory/90">{at(names.nakshatras, moon.nakshatra.index)}</p>
      <p className="mt-3 text-xs leading-relaxed text-brand-lavender">
        {formatLongDate(kundli.birth.date, locale)} · {formatClockTime(kundli.birth.time, labels.form.picker)}
        <br />
        {kundli.birth.place.name}
      </p>
    </div>
  );
}

/**
 * Where the score falls on the traditional scale: low, acceptable (from 18),
 * good (25) and excellent (32), from `astroConfig.milanVerdicts`. Decorative -
 * the score and verdict are already in the text.
 */
function ScoreScale({ score, max, note }: { score: number; max: number; note: string }) {
  const still = useReducedMotion();
  const { average, good, excellent } = astroConfig.milanVerdicts;
  const zones = [
    { from: 0, to: average, colour: "bg-rose-400" },
    { from: average, to: good, colour: "bg-amber-300" },
    { from: good, to: excellent, colour: "bg-brand-gold" },
    { from: excellent, to: max, colour: "bg-emerald-400" },
  ];
  const percent = (value: number) => `${(value / max) * 100}%`;
  return (
    <div className="mx-auto w-full max-w-md">
      <div aria-hidden className="relative">
        <div className="flex h-2 overflow-hidden rounded-full">
          {zones.map((zone) => (
            <span key={zone.from} className={cn("h-full", zone.colour)} style={{ width: percent(zone.to - zone.from) }} />
          ))}
        </div>
        {/* The marker slides to the score as the ring fills. */}
        <m.span
          className="absolute top-1/2"
          initial={still ? false : { left: "0%" }}
          animate={{ left: percent(score) }}
          transition={{ duration: 1.4, ease: EASE_OUT_SOFT }}
        >
          <span className="block size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-brand-indigo bg-brand-ivory shadow-[0_0_0_3px_theme(colors.brand.ivory/30%)]" />
        </m.span>
      </div>
      <div aria-hidden className="relative mt-2 h-4 text-[0.7rem] tabular-nums text-brand-lavender">
        {[0, average, good, excellent, max].map((value) => (
          <span
            key={value}
            className={cn(
              "absolute",
              value === 0 ? "translate-x-0" : value === max ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: percent(value) }}
          >
            {value}
          </span>
        ))}
      </div>
      <p className="mt-3 text-pretty text-center text-xs leading-relaxed text-brand-lavender">{note}</p>
    </div>
  );
}

/**
 * The headline of a Kundli Milan, on a night-sky band: both partners with
 * their Moon sign, star and birth details on either side of the score ring,
 * the verdict, and where the score sits on the traditional scale. Phones put
 * the two partners side by side above the ring.
 */
export function MatchBand({ people, milan, names, labels, locale, ask }: MatchBandProps) {
  return (
    <NightBand>
      <div className="grid grid-cols-2 items-start gap-x-3 gap-y-8 md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-x-8">
        <PersonCard person="boy" kundli={people.boy} names={names} labels={labels} locale={locale} />
        <div className="col-span-2 row-start-2 flex flex-col items-center text-center md:col-span-1 md:col-start-2 md:row-start-1">
          <p className="text-sm font-medium text-brand-lavender">{labels.milan.score}</p>
          <ScoreRing
            score={milan.total}
            max={milan.max}
            caption={fillTemplate(labels.milan.outOf, { max: milan.max })}
            tone="night"
            className="mt-3 w-40 md:w-44"
          />
          <p
            className={cn(
              "mt-4 rounded-full px-4 py-1.5 font-display text-lg font-semibold ring-1",
              VERDICT_TONES[milan.verdict],
            )}
          >
            {labels.milan.verdicts[milan.verdict]}
          </p>
        </div>
        <PersonCard
          person="girl"
          kundli={people.girl}
          names={names}
          labels={labels}
          locale={locale}
          className="md:col-start-3 md:row-start-1"
        />
      </div>

      <p className="mx-auto mt-8 max-w-xl text-pretty text-center leading-relaxed text-brand-ivory/90">
        {labels.milan.verdictTexts[milan.verdict]}
      </p>
      {ask ? <div className="mt-4 flex justify-center text-center">{ask}</div> : null}
      <div className="mt-6">
        <ScoreScale score={milan.total} max={milan.max} note={labels.milan.scaleNote} />
      </div>
    </NightBand>
  );
}
