"use client";

import { CircleAlert, CircleCheck, Contrast, type LucideIcon } from "lucide-react";
import { m } from "motion/react";
import type { ToolLabels } from "@/components/common/astro/kundli-view";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Kundli, MilanResult } from "@/types";
import { kootaValue } from "./koota-values";
import { PEOPLE, PERSON_COLOURS, type Person } from "./people";

type KootaCardsProps = {
  people: Record<Person, Kundli>;
  /** Display name of each partner (their name, or "Boy" / "Girl"). */
  personNames: Record<Person, string>;
  milan: MilanResult;
  names: AstroNames;
  labels: ToolLabels;
};

type Status = "full" | "partial" | "none";

/** Colours and icon per result: green for full points, gold for some, rose for none. The icon repeats it for anyone who can't tell the colours apart. */
const STATUS: Record<Status, { icon: LucideIcon; card: string; badge: string; bar: string }> = {
  full: {
    icon: CircleCheck,
    card: "border-emerald-600/25 bg-emerald-500/[0.06] dark:border-emerald-400/25",
    badge: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  partial: {
    icon: Contrast,
    card: "border-brand-gold/40 bg-brand-gold/[0.07]",
    badge: "bg-brand-gold/20 text-accent-ink",
    bar: "bg-brand-gold",
  },
  none: {
    icon: CircleAlert,
    card: "border-rose-600/25 bg-rose-500/[0.06] dark:border-rose-400/25",
    badge: "bg-rose-600/10 text-rose-800 dark:text-rose-300",
    bar: "bg-rose-500",
  },
};

const statusOf = (score: number, max: number): Status => (score >= max ? "full" : score > 0 ? "partial" : "none");

/**
 * The eight kootas as cards (one column on phones, up to four on desktop), so
 * nothing scrolls sideways: name and meaning, the points with a coloured bar,
 * and what each partner brings, marked with their colour from the band above.
 */
export function KootaCards({ people, personNames, milan, names, labels }: KootaCardsProps) {
  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h3 className="font-display text-2xl font-semibold text-fg">{labels.milan.table}</h3>
        <ul className="flex flex-wrap gap-2 text-xs">
          {(Object.keys(STATUS) as Status[]).map((status) => {
            const Icon = STATUS[status].icon;
            return (
              <li
                key={status}
                className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium", STATUS[status].badge)}
              >
                <Icon className="size-3.5" aria-hidden />
                {labels.milan.legend[status]}
              </li>
            );
          })}
        </ul>
      </div>

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {milan.kootas.map((koota, index) => {
          const tone = STATUS[statusOf(koota.score, koota.max)];
          const Icon = tone.icon;
          return (
            <m.li
              key={koota.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT_SOFT, delay: 0.15 + index * 0.05 }}
              className={cn("flex flex-col rounded-3xl border p-5", tone.card)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-display text-lg font-semibold leading-tight text-fg">{names.kootas[koota.id].name}</h4>
                  <p className="mt-1 text-xs leading-snug text-muted">{names.kootas[koota.id].meaning}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums",
                    tone.badge,
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  <span className="sr-only">{labels.milan.points}: </span>
                  {koota.score}/{koota.max}
                </span>
              </div>
              <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-fg/10">
                <m.span
                  className={cn("block h-full origin-left rounded-full", tone.bar)}
                  style={{ width: `${(koota.score / koota.max) * 100}%` }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.9, ease: EASE_OUT_SOFT, delay: 0.35 + index * 0.05 }}
                />
              </div>
              <dl className="mt-4 space-y-1.5 text-sm">
                {PEOPLE.map((person) => (
                  <div key={person} className="flex items-baseline justify-between gap-3">
                    <dt className="flex min-w-0 items-center gap-2 text-muted">
                      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", PERSON_COLOURS[person].dot)} />
                      <span className="truncate">{personNames[person]}</span>
                    </dt>
                    <dd className="text-right font-medium text-fg">{kootaValue(koota.id, people[person], names)}</dd>
                  </div>
                ))}
              </dl>
            </m.li>
          );
        })}
      </ul>
    </div>
  );
}
