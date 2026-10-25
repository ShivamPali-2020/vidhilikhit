import { Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { FactList } from "@/components/common/astro/FactList";
import { cn } from "@/lib/utils/cn";
import type { AstroNames, Locale, Panchang, UiDictionary } from "@/types";
import { panchangFacts, periods } from "./panchang-view";

type PanchangViewProps = {
  panchang: Panchang;
  names: AstroNames;
  labels: UiDictionary["tools"]["panchang"];
  locale: Locale;
  /** Fixed layout for the A4 report (never depends on the screen's width). */
  print?: boolean;
};

const SKY_ICONS = [Sunrise, Sunset, Moon, Moon];

/**
 * A day's panchang: sunrise and moonrise, the five limbs, the Hindu calendar,
 * and a sunrise-to-sunset bar showing the auspicious and inauspicious periods.
 * Pure render, shared by the page and the PDF.
 */
export function PanchangView({ panchang, names, labels, locale, print }: PanchangViewProps) {
  const facts = panchangFacts(panchang, names, labels, locale);
  const day = periods(panchang, labels, locale);
  const start = new Date(panchang.sunrise).getTime();
  const length = new Date(panchang.sunset).getTime() - start;
  const position = (iso: string) => ((new Date(iso).getTime() - start) / length) * 100;
  const card = cn("rounded-[2rem] border border-border bg-surface", print ? "p-5" : "p-5 md:p-7");

  return (
    <div className={cn("grid gap-6", print ? "grid-cols-2" : "lg:grid-cols-2")}>
      <section className={card}>
        <h3 className="flex items-center gap-2 font-display text-2xl font-semibold text-fg">
          <Sun className="size-5 text-accent-ink" aria-hidden />
          {labels.sunMoon}
        </h3>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {facts.sky.map((fact, index) => {
            const Icon = SKY_ICONS[index] ?? Sun;
            return (
              <li key={fact.label} className="rounded-2xl bg-subtle p-3.5">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <Icon className="size-3.5" aria-hidden />
                  {fact.label}
                </p>
                <p className="mt-1 font-display text-xl font-semibold text-fg">{fact.value}</p>
              </li>
            );
          })}
        </ul>
        <h4 className="mt-6 text-sm font-semibold text-fg">{labels.calendar}</h4>
        <FactList facts={facts.calendar} className="mt-1" />
      </section>

      <section className={card}>
        <h3 className="font-display text-2xl font-semibold text-fg">{labels.limbs}</h3>
        <FactList facts={facts.limbs} className="mt-3" />
      </section>

      <section className={cn(card, print ? "col-span-2" : "lg:col-span-2")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-fg">
            {labels.good} · {labels.avoid}
          </h3>
          <p className="text-sm text-muted">
            {facts.sky[0]?.value} – {facts.sky[1]?.value}
          </p>
        </div>
        {/* Daylight from sunrise to sunset, with each period marked on it. */}
        <div
          aria-hidden
          className="relative mt-5 h-3 rounded-full bg-gradient-to-r from-accent/25 via-accent/40 to-accent/25"
        >
          {day.map((period) => (
            <span
              key={period.key}
              className={cn("absolute inset-y-0 rounded-full", period.good ? "bg-emerald-600/70" : "bg-red-600/60")}
              style={{
                left: `${position(period.span.start)}%`,
                width: `${position(period.span.end) - position(period.span.start)}%`,
              }}
            />
          ))}
        </div>
        <ul className={cn("mt-5 grid gap-3", print ? "grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-4")}>
          {day.map((period) => (
            <li
              key={period.key}
              className={cn(
                "rounded-2xl border p-4",
                period.good ? "border-emerald-600/30 bg-emerald-600/5" : "border-red-600/20 bg-red-600/5",
              )}
            >
              <p className="text-xs font-medium text-muted">{period.good ? labels.good : labels.avoid}</p>
              <p className="mt-1 font-semibold text-fg">{period.label}</p>
              <p className="mt-0.5 text-sm tabular-nums text-fg">{period.range}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
