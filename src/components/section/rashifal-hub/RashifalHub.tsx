import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { rashifalPeriods } from "@/config/horoscope.config";
import { buildRashifal } from "@/lib/astro/rashifal-build";
import { summarize } from "@/lib/astro/rashifal-summary";
import { getAstroNames } from "@/lib/content/get-astro-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { RashifalHubContent, RashifalPeriod, RashifalSummary, SectionProps } from "@/types";
import { RashifalHubViewLazy } from "./RashifalHubView.lazy";

/**
 * All twelve rashis for today, tomorrow, this week and this month, calculated
 * at build time (so search engines see real text) and refreshed in the
 * browser when the build is older than the period.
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
        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted">{content.note}</p>
      </Container>
    </section>
  );
}
