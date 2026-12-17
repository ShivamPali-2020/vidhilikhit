import { Container } from "@/components/common/Container";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { SectionHeading } from "@/components/common/SectionHeading";
import { rashifalPeriods, rashiSlugs } from "@/config/horoscope.config";
import { rashifalYears } from "@/lib/astro/rashifal-years";
import { buildRashifal } from "@/lib/astro/rashifal-build";
import { summarize } from "@/lib/astro/rashifal-summary";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { at } from "@/lib/utils/at";
import type { RashifalHubContent, RashifalPeriod, RashifalSummary, SectionProps } from "@/types";
import { RashifalHubViewLazy } from "./RashifalHubView.lazy";

/**
 * All twelve rashis for today, tomorrow, this week and this month, calculated
 * at build time (so search engines see real text) and refreshed in the
 * browser when the build is older than the period. Under them, links to
 * each rashi's year (`/horoscope/<year>/<rashi>/`).
 */
export async function RashifalHub({ id, content, locale }: SectionProps<RashifalHubContent>) {
  const [names, dict, ...periods] = await Promise.all([
    getAstroNames(locale),
    getDictionary(locale),
    ...rashifalPeriods.map((period) => buildRashifal(period, locale)),
  ]);
  const summaries = Object.fromEntries(
    rashifalPeriods.map((period, index) => [period, (periods[index] ?? []).map(summarize)]),
  ) as Record<RashifalPeriod, RashifalSummary[]>;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-14 md:py-20">
      <Container>
        <SectionHeading id={`${id}-title`} title={content.title} subtitle={content.subtitle} />
        <div className="mt-10">
          <RashifalHubViewLazy summaries={summaries} names={names} labels={dict.horoscope} formLabels={dict.tools.form} locale={locale} />
        </div>
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {rashifalYears.map((year) => (
            <nav key={year} aria-labelledby={`${id}-year-${year}`} className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
              <h3 id={`${id}-year-${year}`} className="font-display text-2xl font-semibold text-fg">
                {fillTemplate(dict.horoscope.yearHub.title, { year })}
              </h3>
              <p className="mt-1 text-muted">{dict.horoscope.yearHub.text}</p>
              <ul className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {names.rashis.map((entry, index) => (
                  <li key={entry.name}>
                    <LocalizedLink
                      href={`/horoscope/${year}/${at(rashiSlugs, index)}/`}
                      locale={locale}
                      className="flex flex-col items-center gap-1 rounded-2xl p-3 text-center text-sm text-muted transition-colors hover:bg-subtle hover:text-fg"
                    >
                      <RashiGlyph rashi={index} className="size-6 text-accent-ink" />
                      {entry.name} {year}
                    </LocalizedLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted">{content.note}</p>
      </Container>
    </section>
  );
}
