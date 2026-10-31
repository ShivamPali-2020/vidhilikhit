"use client";

import { AreaMeters } from "@/components/common/astro/rashifal/AreaMeters";
import { LuckyChips } from "@/components/common/astro/rashifal/LuckyChips";
import { useLiveRashifal } from "@/components/common/astro/rashifal/use-live-rashifal";
import { formatPeriod } from "@/lib/format";
import type { LifeArea, Locale, RashifalPeriod, RashifalReading, UiDictionary } from "@/types";

type LiveReadingProps = {
  period: RashifalPeriod;
  /** The build day's reading for this rashi. */
  initial: RashifalReading;
  locale: Locale;
  labels: UiDictionary["horoscope"];
};

/** One rashi's reading, rewritten in the browser if the page was built for an earlier period. */
export function LiveReading({ period, initial, locale, labels }: LiveReadingProps) {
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

  return (
    <div aria-busy={refreshing} className="space-y-8">
      <p className="text-sm font-medium text-accent-ink">{formatPeriod(period, reading.start, reading.end, locale)}</p>
      <div className="space-y-4 text-pretty text-lg leading-relaxed text-fg">
        {reading.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <AreaMeters scores={scores} texts={texts} labels={labels} />
      <LuckyChips color={reading.luckyColor} number={reading.luckyNumber} labels={labels} />
    </div>
  );
}
