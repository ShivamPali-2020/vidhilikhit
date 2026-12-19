"use client";

import { Hourglass, Star } from "lucide-react";
import { m } from "motion/react";
import type { ReactNode } from "react";
import { keyFacts, type ToolLabels } from "@/components/common/astro/kundli-view";
import { BirthChips, NightBand } from "@/components/common/astro/NightBand";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { activePeriod } from "@/lib/astro/dasha";
import { fillTemplate, formatMonthYearOf } from "@/lib/format";
import type { AstroNames, Kundli, Locale } from "@/types";

type KundliBandProps = {
  kundli: Kundli;
  names: AstroNames;
  labels: ToolLabels;
  locale: Locale;
  /** A quiet "Ask Siddhesh" nudge under the running dasha (`AskLink`, dark tone). */
  ask?: ReactNode;
  /** When the chart was calculated (picks the running dasha). */
  now: Date;
};

/**
 * The headline of a Kundli, on a night-sky band: the birth details it was
 * made from, the four facts people look for first (ascendant, Moon sign,
 * birth star, Sun sign) with their glyphs, and the dasha running now with
 * how far through it the person is.
 */
export function KundliBand({ kundli, names, labels, locale, ask, now }: KundliBandProps) {
  const k = labels.kundli;
  const maha = activePeriod(kundli.dasha, now);
  const antar = maha ? activePeriod(maha.antardashas, now) : undefined;
  const elapsed = maha
    ? Math.min(1, Math.max(0, (now.getTime() - Date.parse(maha.start)) / (Date.parse(maha.end) - Date.parse(maha.start))))
    : 0;

  return (
    <NightBand>
      <BirthChips birth={kundli.birth} labels={labels.form} locale={locale} />

      <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {keyFacts(kundli, names, labels).map((fact, index) => (
          <m.li
            key={fact.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT_SOFT, delay: 0.15 + index * 0.08 }}
            className="min-w-0 rounded-3xl bg-brand-ivory/[0.06] p-4 ring-1 ring-brand-ivory/10 md:p-5"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-brand-gold/15 text-brand-gold">
              {fact.rashi !== null ? (
                <RashiGlyph rashi={fact.rashi} className="size-6" />
              ) : (
                <Star className="size-5 fill-current" aria-hidden />
              )}
            </span>
            <p className="mt-3 text-xs leading-snug text-brand-lavender">{fact.label}</p>
            <p className="mt-1 break-words font-display text-xl font-semibold leading-tight text-brand-ivory md:text-2xl">
              {fact.value}
            </p>
            <p className="mt-0.5 text-sm text-brand-lavender/80">{fact.detail}</p>
          </m.li>
        ))}
      </ul>

      {maha ? (
        <div className="mt-4 flex gap-4 rounded-3xl bg-brand-ivory/[0.06] p-4 ring-1 ring-brand-ivory/10 md:p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-gold/15 text-brand-gold">
            <Hourglass className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-brand-gold">{k.current}</p>
            <p className="mt-1 text-brand-ivory">
              <span className="font-semibold">{names.grahas[maha.lord].name}</span> {k.mahadasha}
              {antar ? (
                <>
                  {" · "}
                  <span className="font-semibold">{names.grahas[antar.lord].name}</span> {k.antardasha}
                </>
              ) : null}
            </p>
            {/* How far through the mahadasha the person is. */}
            <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-brand-ivory/15">
              <m.span
                className="block h-full origin-left rounded-full bg-brand-gold"
                style={{ width: `${elapsed * 100}%` }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 1.2, ease: EASE_OUT_SOFT, delay: 0.5 }}
              />
            </div>
            <p className="mt-2 text-xs text-brand-lavender">
              {fillTemplate(k.period, { from: formatMonthYearOf(maha.start, locale), to: formatMonthYearOf(maha.end, locale) })}
            </p>
            {ask ? <div className="mt-3">{ask}</div> : null}
          </div>
        </div>
      ) : null}
    </NightBand>
  );
}
