"use client";

import { Plus } from "lucide-react";
import { AreaMeters } from "@/components/common/astro/rashifal/AreaMeters";
import { LuckyChips } from "@/components/common/astro/rashifal/LuckyChips";
import { useLiveRashifal } from "@/components/common/astro/rashifal/use-live-rashifal";
import { rashifalFaq, rashifalValues, type RashiNames } from "@/lib/astro/rashifal-faq";
import { fillTemplate, formatPeriod } from "@/lib/format";
import type { LifeArea, Locale, RashifalPeriod, RashifalReading, UiDictionary } from "@/types";
import type { RashifalDetailContent } from "./rashifal-detail.schema";

type LiveReadingProps = {
  period: RashifalPeriod;
  /** The build day's reading for this rashi. */
  initial: RashifalReading;
  locale: Locale;
  labels: UiDictionary["horoscope"];
  /** This rashi's names for the words' placeholders. */
  names: RashiNames;
  content: Pick<RashifalDetailContent, "lead" | "faq" | "basedOn" | "personal">;
};

/**
 * One rashi's reading, rewritten in the browser if the page was built for an
 * earlier period. Answer-first: the first line opens with the rashi and the
 * date in bold. Its questions (answered from the reading) follow; the page
 * gives search engines the build day's as `FAQPage`.
 */
export function LiveReading({ period, initial, locale, labels, names, content }: LiveReadingProps) {
  const { items, refreshing } = useLiveRashifal(period, [initial], locale, (readings) =>
    readings.filter((reading) => reading.rashi === initial.rashi),
  );
  const reading = items[0] ?? initial;
  const texts = Object.fromEntries(Object.entries(reading.areas).map(([area, value]) => [area, value.text])) as Record<
    LifeArea,
    string
  >;
  const scores = Object.fromEntries(
    Object.entries(reading.areas).map(([area, value]) => [area, value.score]),
  ) as Record<LifeArea, number>;
  const [first, ...rest] = reading.paragraphs;
  const faq = rashifalFaq(content, names, reading, labels, locale);

  return (
    <div aria-busy={refreshing} className="space-y-8">
      <p className="text-sm font-medium text-accent-ink">{formatPeriod(period, reading.start, reading.end, locale)}</p>
      <div className="space-y-4 text-pretty text-lg leading-relaxed text-fg">
        {first ? (
          <p>
            <strong className="font-semibold">{fillTemplate(content.lead[period], rashifalValues(names, reading, locale))}</strong>{" "}
            {first}
          </p>
        ) : null}
        {rest.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <AreaMeters scores={scores} texts={texts} labels={labels} />
      <LuckyChips color={reading.luckyColor} number={reading.luckyNumber} labels={labels} />
      <p className="text-sm text-muted">{fillTemplate(content.basedOn, names)}</p>
      <div>
        <h2 className="font-display text-2xl font-semibold text-fg">{content.faq.title}</h2>
        <div className="mt-4 space-y-3">
          {faq.map((item) => (
            <details
              key={item.question}
              className="group rounded-2xl border border-border bg-surface transition-colors open:border-accent-ink/40"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                {item.question}
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-subtle text-accent-ink transition-transform duration-300 group-open:rotate-45">
                  <Plus className="size-4" aria-hidden />
                </span>
              </summary>
              <p className="px-5 pb-5 text-pretty leading-relaxed text-muted">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
