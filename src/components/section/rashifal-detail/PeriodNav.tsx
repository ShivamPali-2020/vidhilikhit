import { LocalizedLink } from "@/components/common/LocalizedLink";
import { rashifalPeriods } from "@/config/horoscope.config";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Locale, RashifalPeriod, UiDictionary } from "@/types";

type PeriodNavProps = {
  slug: string;
  /** The page's period, or its year on a yearly page. */
  current: RashifalPeriod | number;
  labels: UiDictionary["horoscope"];
  locale: Locale;
};

/** Today, tomorrow, this week, this month, this year and next year, for one rashi. */
export function PeriodNav({ slug, current, labels, locale }: PeriodNavProps) {
  const options: { key: RashifalPeriod | number; href: string; label: string }[] = [
    ...rashifalPeriods.map((period) => ({ key: period, href: `/horoscope/${period}/${slug}/`, label: labels.periods[period] })),
    ...rashifalYears.map((year) => ({ key: year, href: `/horoscope/${year}/${slug}/`, label: fillTemplate(labels.year, { year }) })),
  ];
  return (
    <nav aria-label={labels.periodNav} className="mt-8 flex flex-wrap gap-2">
      {options.map((option) => (
        <LocalizedLink
          key={option.key}
          href={option.href}
          locale={locale}
          aria-current={option.key === current ? "page" : undefined}
          className={cn(
            "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
            option.key === current ? "border-primary bg-primary text-on-primary" : "border-border bg-surface/70 text-muted hover:text-fg",
          )}
        >
          {option.label}
        </LocalizedLink>
      ))}
    </nav>
  );
}
