"use client";

import { ArrowRight } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useEffectEvent, useState } from "react";
import { AreaMeters } from "@/components/common/astro/rashifal/AreaMeters";
import { LuckyChips } from "@/components/common/astro/rashifal/LuckyChips";
import { useLiveRashifal } from "@/components/common/astro/rashifal/use-live-rashifal";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { ButtonLink } from "@/components/common/Button";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { rashiSlugs } from "@/config/horoscope.config";
import { useMyRashi } from "@/hooks/use-my-rashi";
import { meSnapshot, parseMe } from "@/lib/account/me";
import { foundRashiSnapshot, parseRashi } from "@/lib/account/my-rashi";
import { summarize } from "@/lib/astro/rashifal-summary";
import { at } from "@/lib/utils/at";
import { cn } from "@/lib/utils/cn";
import type { Cta } from "@/lib/content/schema-primitives";
import type { AstroNames, Locale, RashifalSummary, UiDictionary } from "@/types";

type RashifalWheelViewProps = {
  today: RashifalSummary[];
  tomorrow: RashifalSummary[];
  names: AstroNames;
  labels: UiDictionary["horoscope"];
  locale: Locale;
  cta: Cta;
};

const STORAGE_KEY = "vl-rashi";
const SPRING = { type: "spring", stiffness: 70, damping: 16 } as const;

/**
 * The wheel: twelve glyphs on a ring. Choosing one turns the wheel (a spring)
 * until it sits at the top, and shows its reading for today or tomorrow.
 * Phones get a swipeable row of chips instead of the ring. The choice is
 * remembered in this browser; before one, the visitor starts on their own
 * rashi (found with "Find my rashi", or from a signed-in profile).
 */
export function RashifalWheelView({ today, tomorrow, names, labels, locale, cta }: RashifalWheelViewProps) {
  const [selected, setSelected] = useState(0);
  // Wheel rotation in degrees; the chosen glyph sits at the top.
  const [turn, setTurn] = useState(0);
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const live = {
    today: useLiveRashifal("today", today, locale, (readings) => readings.map(summarize)).items,
    tomorrow: useLiveRashifal("tomorrow", tomorrow, locale, (readings) => readings.map(summarize)).items,
  };
  const summary = live[day][selected] ?? at(live[day], 0);
  const knowsRashi = useMyRashi().rashi !== null;
  const rashi = at(names.rashis, selected);

  const restore = useEffectEvent(() => {
    try {
      // The visitor's last choice; otherwise their own rashi (found here, or their profile's Moon sign).
      const stored = window.localStorage.getItem(STORAGE_KEY);
      const saved = stored === null ? (parseRashi(foundRashiSnapshot()) ?? parseMe(meSnapshot())?.moonSign ?? 0) : Number(stored);
      if (Number.isInteger(saved) && saved > 0 && saved < 12) {
        setSelected(saved);
        setTurn(-saved * 30);
      }
    } catch {
      // Storage blocked: start from Mesh.
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => restore());
    return () => cancelAnimationFrame(frame);
  }, []);

  const select = (index: number) => {
    // Turn the shorter way round to the chosen glyph.
    const delta = ((((index - selected) % 12) + 18) % 12) - 6;
    setTurn((current) => current - delta * 30);
    setSelected(index);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(index));
    } catch {
      // Not remembered; that's fine.
    }
  };

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
      {/* Ring (tablets and up). */}
      <div className="relative mx-auto hidden aspect-square w-full max-w-[26rem] md:block">
        <div aria-hidden className="absolute inset-[9%] rounded-full border border-dashed border-accent-ink/30" />
        <div aria-hidden className="absolute inset-[27%] rounded-full bg-gradient-to-b from-accent/15 to-transparent" />
        <m.div
          role="group"
          aria-label={labels.choose}
          className="absolute inset-0"
          animate={{ rotate: turn }}
          transition={SPRING}
        >
          {names.rashis.map((entry, index) => (
            <div
              key={entry.name}
              className="absolute left-1/2 top-1/2 size-14"
              style={{
                transform: `translate(-50%, -50%) rotate(${index * 30}deg) translateY(-11.2rem) rotate(${-index * 30}deg)`,
              }}
            >
              <m.button
                type="button"
                aria-pressed={selected === index}
                aria-label={entry.name}
                onClick={() => select(index)}
                animate={{ rotate: -turn }}
                transition={SPRING}
                className={cn(
                  "flex size-full items-center justify-center rounded-full border transition-colors",
                  selected === index
                    ? "border-accent-ink bg-primary text-on-primary shadow-lg"
                    : "border-border bg-surface text-accent-ink hover:border-accent-ink/60",
                )}
              >
                <RashiGlyph rashi={index} className="size-6" />
              </m.button>
            </div>
          ))}
        </m.div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <RashiGlyph rashi={selected} className="size-14 text-accent-ink" />
          <p className="mt-2 font-display text-3xl font-semibold text-fg">{rashi.name}</p>
          <p className="text-sm text-muted">{rashi.western}</p>
        </div>
      </div>

      {/* Chips (phones). */}
      <div
        role="group"
        aria-label={labels.choose}
        className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
      >
        {names.rashis.map((entry, index) => (
          <div key={entry.name} className="snap-start">
            <button
              type="button"
              aria-pressed={selected === index}
              onClick={() => select(index)}
              className={cn(
                "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium",
                selected === index ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-fg",
              )}
            >
              <RashiGlyph rashi={index} className="size-4" />
              {entry.name}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-display text-2xl font-semibold text-fg">
            {rashi.name} <span className="text-base font-normal text-muted">· {rashi.western}</span>
          </p>
          <div
            role="group"
            aria-label={labels.periodNav}
            className="inline-flex rounded-full border border-border p-1 text-sm"
          >
            {(["today", "tomorrow"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={day === option}
                onClick={() => setDay(option)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 font-medium transition-colors",
                  day === option ? "bg-primary text-on-primary" : "text-muted hover:text-fg",
                )}
              >
                {labels.periods[option]}
              </button>
            ))}
          </div>
        </div>
        <m.p
          key={`${day}-${selected}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 min-h-[6.5rem] text-pretty leading-relaxed text-muted"
        >
          {summary.lead}
        </m.p>
        <AreaMeters scores={summary.scores} labels={labels} compact className="mt-5" />
        <LuckyChips color={summary.luckyColor} number={summary.luckyNumber} labels={labels} className="mt-5" />
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <ButtonLink href={`/horoscope/${day}/${at(rashiSlugs, selected)}/`} locale={locale}>
            {labels.readMore}
            <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <LocalizedLink
            href={cta.href}
            locale={locale}
            className="text-sm font-semibold text-accent-ink hover:underline"
          >
            {cta.label}
          </LocalizedLink>
        </div>
        {knowsRashi ? null : (
          <LocalizedLink href="/horoscope/#find-rashi" locale={locale} className="mt-4 inline-block text-sm text-muted hover:text-fg hover:underline">
            {labels.dontKnow}
          </LocalizedLink>
        )}
      </div>
    </div>
  );
}
