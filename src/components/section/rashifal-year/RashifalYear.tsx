import { CalendarCheck2, CalendarX2, Orbit, Plus } from "lucide-react";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { AreaMeters } from "@/components/common/astro/rashifal/AreaMeters";
import { AskLink } from "@/components/common/astro/AskLink";
import { LuckyChips } from "@/components/common/astro/rashifal/LuckyChips";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { StarField } from "@/components/common/StarField";
import { rashiSlugs } from "@/config/horoscope.config";
import type { RashiNames } from "@/lib/astro/rashifal-faq";
import { saturnSummary, yearDates, yearFaq, yearMonths, yearOverview, yearValues } from "@/lib/astro/rashifal-year-words";
import { toolBooking } from "@/lib/catalog/tool-booking";
import { fillTemplate } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type {
  AstroNames,
  Breadcrumbs as BreadcrumbTrail,
  LifeArea,
  Locale,
  RashifalYearReading,
  UiDictionary,
  YearGraha,
} from "@/types";
import { PeriodNav } from "../rashifal-detail/PeriodNav";
import { RashifalNudge } from "../rashifal-detail/RashifalNudge";
import type { RashifalYearContent } from "./rashifal-year.schema";

type RashifalYearProps = {
  reading: RashifalYearReading;
  content: RashifalYearContent;
  names: AstroNames;
  rashiNames: RashiNames;
  dict: UiDictionary;
  breadcrumbs: BreadcrumbTrail;
  locale: Locale;
};

const GRAHA_ORDER: readonly YearGraha[] = ["jupiter", "saturn", "rahu"];

/**
 * One rashi's year (docs/seo/SKILL.md → Rashifal of the year): the overview first
 * (answer-first), the slow planets' stays with their dates, Sade Sati and
 * Saturn's dhaiya, the four areas, the best and careful months, the year's
 * lucky colour and number, and questions. Engine only: nothing comes from the dashboard.
 * Under the reading, the same quiet ask line and corner card as the daily pages
 * (docs/sections/kundli-tool/SKILL.md → Nudges).
 * Built once a year's sky is known; nothing changes in the browser.
 */
export function RashifalYear({ reading, content, names, rashiNames, dict, breadcrumbs, locale }: RashifalYearProps) {
  const labels = dict.horoscope;
  const values = yearValues(rashiNames, reading.year);
  const fill = (text: string) => fillTemplate(text, values);
  const slug = at(rashiSlugs, reading.rashi);
  const faq = yearFaq(content, rashiNames, reading, names, locale);
  const texts = Object.fromEntries(Object.entries(reading.areas).map(([area, value]) => [area, value.text])) as Record<LifeArea, string>;
  const scores = Object.fromEntries(Object.entries(reading.areas).map(([area, value]) => [area, value.score])) as Record<LifeArea, number>;

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-border/60 pb-10 pt-28 md:pb-14 md:pt-36">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_85%_0%,rgb(var(--c-accent)/0.16),transparent_70%)]"
        />
        <StarField className="-z-10 opacity-60" />
        <RashiGlyph
          rashi={reading.rashi}
          className="pointer-events-none absolute -right-10 top-24 -z-10 size-72 text-accent-ink opacity-[0.08] md:right-10 md:size-96"
        />
        <Container>
          <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise" />
          <div className="mt-6 flex items-center gap-4">
            <span className="inline-flex size-16 shrink-0 items-center justify-center rounded-3xl bg-surface text-accent-ink ring-1 ring-border md:size-20">
              <RashiGlyph rashi={reading.rashi} className="size-9 md:size-11" />
            </span>
            <div>
              <h1 className="text-balance font-display text-4xl font-semibold leading-tight text-fg motion-safe:animate-settle sm:text-5xl">
                {fill(content.title)}
              </h1>
              <p className="mt-1 text-muted">{fill(content.subtitle)}</p>
            </div>
          </div>
          <PeriodNav slug={slug} current={reading.year} labels={labels} locale={locale} />
        </Container>
      </section>

      <section className="py-12 md:py-16">
        <Container className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-10">
            <p className="text-pretty text-lg leading-relaxed text-fg">
              <strong className="font-semibold">{fill(content.lead)}</strong> {yearOverview(content, rashiNames, reading)}
            </p>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{content.planets.title}</h2>
              <div className="mt-4 space-y-4">
                {GRAHA_ORDER.map((graha) => {
                  const stays = reading.stays.filter((stay) => stay.graha === graha);
                  return (
                    <section key={graha} aria-labelledby={`year-${graha}`} className="rounded-[2rem] border border-border bg-surface p-5">
                      <h3 id={`year-${graha}`} className="flex items-center gap-2 font-semibold text-fg">
                        <Orbit className="size-4 text-accent-ink" aria-hidden />
                        {content.planets[graha]}
                      </h3>
                      <ol className="mt-3 space-y-3">
                        {stays.map((stay) => (
                          <li key={stay.start} className="border-l-2 border-accent-ink/40 pl-4">
                            <p className="text-sm font-medium text-accent-ink">
                              {yearDates(content, stay, locale)} ·{" "}
                              {fillTemplate(content.planets.stay, { graha: names.grahas[graha].name, sign: at(names.rashis, stay.rashi).name })}
                            </p>
                            <p className="mt-1 text-pretty leading-relaxed text-fg">{stay.text}</p>
                          </li>
                        ))}
                      </ol>
                      {graha === "rahu" ? (
                        <p className="mt-3 text-sm text-muted">
                          {fillTemplate(content.planets.ketu, { sign: at(names.rashis, ((stays[0]?.rashi ?? 0) + 6) % 12).name })}
                        </p>
                      ) : null}
                    </section>
                  );
                })}
              </div>
              {reading.stations.length > 0 ? (
                <div className="mt-4">
                  <h3 className="font-semibold text-fg">{content.planets.stations}</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-pretty text-muted">
                    {reading.stations.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{content.saturn.title}</h2>
              <p className="mt-3 text-pretty leading-relaxed text-fg">{saturnSummary(content, rashiNames, reading, locale)}</p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{fill(content.areasTitle)}</h2>
              <AreaMeters scores={scores} texts={texts} labels={labels} className="mt-4" />
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{content.months.title}</h2>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-surface p-4">
                  <dt className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    <CalendarCheck2 className="size-4" aria-hidden />
                    {content.months.best}
                  </dt>
                  <dd className="mt-1 text-fg">{yearMonths(reading.bestMonths, locale)}</dd>
                </div>
                {reading.carefulMonths.length > 0 ? (
                  <div className="rounded-2xl border border-border bg-surface p-4">
                    <dt className="flex items-center gap-2 text-sm font-semibold text-accent-ink">
                      <CalendarX2 className="size-4" aria-hidden />
                      {content.months.careful}
                    </dt>
                    <dd className="mt-1 text-fg">{yearMonths(reading.carefulMonths, locale)}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{fill(content.luckyTitle)}</h2>
              <LuckyChips color={reading.luckyColor} number={reading.luckyNumber} labels={labels} className="mt-3" />
            </div>

            <p className="text-sm text-muted">{fill(content.basedOn)}</p>

            <RashifalNudge
              rashi={slug}
              title={fillTemplate(dict.tools.ask.popup.rashifalTitle, rashiNames)}
              text={dict.tools.ask.popup.rashifal}
              message={fillTemplate(dict.tools.ask.popup.rashifalMessage, rashiNames)}
              booking={toolBooking(content.personal.href, locale, dict)}
              href={content.personal.href}
              labels={dict.tools.ask.popup}
              locale={locale}
            >
              <AskLink
                tool="rashifal"
                label={fillTemplate(dict.tools.ask.rashifal.label, rashiNames)}
                hint={dict.tools.ask.hint}
                message={fillTemplate(dict.tools.ask.rashifal.message, {
                  rashi: rashiNames.rashi,
                  period: fillTemplate(labels.year, { year: reading.year }),
                })}
              />
            </RashifalNudge>

            <div>
              <h2 className="font-display text-2xl font-semibold text-fg">{fill(content.faq.title)}</h2>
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

          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory">
              <p className="font-display text-2xl font-semibold">{fill(content.personal.title)}</p>
              <p className="mt-2 text-brand-lavender">{content.personal.text}</p>
              <ButtonLink href={content.personal.href} locale={locale} className="mt-5 bg-brand-gold text-brand-indigo shadow-none">
                {content.personal.label}
              </ButtonLink>
            </div>
            <nav aria-label={labels.rashiNav} className="rounded-[2rem] border border-border bg-surface p-5">
              <p className="font-semibold text-fg">{fill(content.other)}</p>
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {names.rashis.map((entry, index) => (
                  <li key={entry.name}>
                    <LocalizedLink
                      href={`/horoscope/${reading.year}/${at(rashiSlugs, index)}/`}
                      locale={locale}
                      aria-current={index === reading.rashi ? "page" : undefined}
                      className="flex flex-col items-center gap-1 rounded-2xl p-2 text-center text-xs text-muted transition-colors hover:bg-subtle hover:text-fg aria-[current=page]:bg-subtle aria-[current=page]:font-semibold aria-[current=page]:text-fg"
                    >
                      <RashiGlyph rashi={index} className="size-5 text-accent-ink" />
                      {entry.name}
                    </LocalizedLink>
                  </li>
                ))}
              </ul>
              <LocalizedLink href="/horoscope/#find-rashi" locale={locale} className="mt-4 block text-sm font-semibold text-accent-ink hover:underline">
                {labels.dontKnow}
              </LocalizedLink>
            </nav>
          </aside>
        </Container>
      </section>
    </>
  );
}
