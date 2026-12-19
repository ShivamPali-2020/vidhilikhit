import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { AskLink } from "@/components/common/astro/AskLink";
import { RashiGlyph } from "@/components/common/astro/RashiGlyph";
import { StarField } from "@/components/common/StarField";
import { rashiSlugs } from "@/config/horoscope.config";
import type { RashiNames } from "@/lib/astro/rashifal-faq";
import { toolBooking } from "@/lib/catalog/tool-booking";
import { fillTemplate } from "@/lib/format";
import { at } from "@/lib/utils/at";
import type {
  AstroNames,
  Breadcrumbs as BreadcrumbTrail,
  Locale,
  RashifalPeriod,
  RashifalReading,
  UiDictionary,
} from "@/types";
import { LiveReading } from "./LiveReading";
import { PeriodNav } from "./PeriodNav";
import { RashifalNudge } from "./RashifalNudge";
import type { RashifalDetailContent } from "./rashifal-detail.schema";

type RashifalDetailProps = {
  rashi: number;
  period: RashifalPeriod;
  reading: RashifalReading;
  content: RashifalDetailContent;
  names: AstroNames;
  /** This rashi's names for the words' `{rashi}`, `{latin}` and `{western}`. */
  rashiNames: RashiNames;
  dict: UiDictionary;
  breadcrumbs: BreadcrumbTrail;
  locale: Locale;
};

/**
 * One rashi's horoscope page: glyph and title (its other names under it),
 * links to the other periods and rashis, the reading (answer-first, with
 * meters, lucky colour and questions), one quiet "ask Siddhesh" line under it
 * and the corner card once it's read (docs/sections/kundli-tool/SKILL.md →
 * Nudges), and an invitation to a personal reading.
 */
export function RashifalDetail({
  rashi,
  period,
  reading,
  content,
  names,
  rashiNames,
  dict,
  breadcrumbs,
  locale,
}: RashifalDetailProps) {
  const fill = (text: string) => fillTemplate(text, rashiNames);
  const slug = at(rashiSlugs, rashi);
  const labels = dict.horoscope;

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-border/60 pb-10 pt-28 md:pb-14 md:pt-36">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_85%_0%,rgb(var(--c-accent)/0.16),transparent_70%)]"
        />
        <StarField className="-z-10 opacity-60" />
        <RashiGlyph
          rashi={rashi}
          className="pointer-events-none absolute -right-10 top-24 -z-10 size-72 text-accent-ink opacity-[0.08] md:right-10 md:size-96"
        />
        <Container>
          <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise" />
          <div className="mt-6 flex items-center gap-4">
            <span className="inline-flex size-16 shrink-0 items-center justify-center rounded-3xl bg-surface text-accent-ink ring-1 ring-border md:size-20">
              <RashiGlyph rashi={rashi} className="size-9 md:size-11" />
            </span>
            <div>
              <h1 className="text-balance font-display text-4xl font-semibold leading-tight text-fg motion-safe:animate-settle sm:text-5xl">
                {fill(content.titles[period])}
              </h1>
              <p className="mt-1 text-muted">{fill(content.subtitle)}</p>
            </div>
          </div>
          <PeriodNav slug={slug} current={period} labels={labels} locale={locale} />
        </Container>
      </section>

      <section className="py-12 md:py-16">
        <Container className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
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
            <LiveReading
              period={period}
              initial={reading}
              locale={locale}
              labels={labels}
              names={rashiNames}
              content={content}
            />
            <AskLink
              tool="rashifal"
              label={fillTemplate(dict.tools.ask.rashifal.label, rashiNames)}
              hint={dict.tools.ask.hint}
              message={fillTemplate(dict.tools.ask.rashifal.message, {
                rashi: rashiNames.rashi,
                period: labels.periods[period],
              })}
              className="mt-8"
            />
          </RashifalNudge>
          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory">
              <p className="font-display text-2xl font-semibold">{fill(content.personal.title)}</p>
              <p className="mt-2 text-brand-lavender">{content.personal.text}</p>
              <ButtonLink
                href={content.personal.href}
                locale={locale}
                className="mt-5 bg-brand-gold text-brand-indigo shadow-none"
              >
                {content.personal.label}
              </ButtonLink>
            </div>
            <nav aria-label={labels.rashiNav} className="rounded-[2rem] border border-border bg-surface p-5">
              <p className="font-semibold text-fg">{labels.otherRashis}</p>
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {names.rashis.map((entry, index) => (
                  <li key={entry.name}>
                    <LocalizedLink
                      href={`/horoscope/${period}/${at(rashiSlugs, index)}/`}
                      locale={locale}
                      aria-current={index === rashi ? "page" : undefined}
                      className="flex flex-col items-center gap-1 rounded-2xl p-2 text-center text-xs text-muted transition-colors hover:bg-subtle hover:text-fg aria-[current=page]:bg-subtle aria-[current=page]:font-semibold aria-[current=page]:text-fg"
                    >
                      <RashiGlyph rashi={index} className="size-5 text-accent-ink" />
                      {entry.name}
                    </LocalizedLink>
                  </li>
                ))}
              </ul>
              <LocalizedLink
                href="/horoscope/#find-rashi"
                locale={locale}
                className="mt-4 block text-sm font-semibold text-accent-ink hover:underline"
              >
                {labels.dontKnow}
              </LocalizedLink>
            </nav>
          </aside>
        </Container>
      </section>
    </>
  );
}
