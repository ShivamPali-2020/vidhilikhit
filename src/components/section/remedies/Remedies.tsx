import { ArrowRight, Check } from "lucide-react";
import { RemedyArt } from "@/components/common/art/RemedyArt";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { OfferPrice } from "@/components/common/offers/OfferPrice";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { SectionHeading } from "@/components/common/SectionHeading";
import { formatDuration } from "@/lib/booking";
import { getRemedies, getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils/cn";
import type { RemediesContent, SectionProps } from "@/types";
import { RemedyFlipCard, type RemedyCardData } from "./RemedyFlipCard";

/**
 * The six remedy traditions. `teaser`: flip cards with sacred-geometry art.
 * `full`: alternating panels with practices and the related consultation.
 */
export async function Remedies({ id, content, variant, locale }: SectionProps<RemediesContent>) {
  const dict = await getDictionary(locale);
  const services = new Map(getServices(locale).map((service) => [service.slug, service]));
  const remedies = getRemedies(locale).map((remedy) => {
    const service = services.get(remedy.relatedService);
    if (!service) throw new Error(`Remedy "${remedy.id}" links to unknown consultation "${remedy.relatedService}"`);
    return { ...remedy, service };
  });

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("relative scroll-mt-24 py-20 md:py-24", variant === "teaser" && "bg-subtle")}
    >
      <Container>
        <SectionHeading id={`${id}-title`} eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />

        {variant === "full" ? (
          <div className="mt-16 space-y-8 md:space-y-12">
            {remedies.map((remedy, index) => (
              <Reveal key={remedy.id}>
                <article
                  id={remedy.id}
                  className={cn(
                    "group grid scroll-mt-28 grid-cols-1 items-center gap-8 rounded-[2rem] border border-border bg-surface p-6 md:gap-12 md:p-10",
                    // Art alternates sides; the columns swap with it.
                    index % 2 === 1 ? "md:grid-cols-[1fr_16rem]" : "md:grid-cols-[16rem_1fr]",
                  )}
                >
                  <div className={cn("relative mx-auto", index % 2 === 1 && "md:order-last")}>
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgb(var(--c-accent)/0.25),transparent)]"
                    />
                    <RemedyArt
                      remedy={remedy.id}
                      className="relative size-44 text-accent-ink transition-transform duration-1000 group-hover:rotate-[30deg] motion-reduce:transition-none md:size-56"
                    />
                  </div>
                  <div>
                    <h3 className="font-display text-3xl font-semibold text-fg md:text-4xl">{remedy.name}</h3>
                    <p className="mt-1 text-accent-ink">{remedy.tagline}</p>
                    <p className="mt-4 text-pretty leading-relaxed text-muted">{remedy.description}</p>
                    <p className="mt-6 text-sm font-semibold text-fg">{dict.remedies.practices}</p>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {remedy.practices.map((practice) => (
                        <li key={practice} className="flex gap-2 text-sm text-fg">
                          <Check className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                          {practice}
                        </li>
                      ))}
                    </ul>
                    <LocalizedLink
                      href={`/services/${remedy.service.slug}/`}
                      locale={locale}
                      className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-border bg-subtle px-4 py-3 transition-colors hover:border-accent-ink/50"
                    >
                      <span>
                        <span className="block text-xs font-semibold text-muted">{dict.remedies.related}</span>
                        <span className="block font-semibold text-fg">{remedy.service.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
                        <OfferPrice slug={remedy.service.slug} priceInr={remedy.service.priceInr} locale={locale} labels={dict.offers} layout="inline" /> ·{" "}
                        {formatDuration(remedy.service.durationMinutes, dict)}
                        <ArrowRight className="size-4 text-accent-ink" aria-hidden />
                      </span>
                    </LocalizedLink>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        ) : (
          // A swipeable row on phones (like the consultations), a grid from `sm` up.
          <StaggerGroup className="-mx-4 mt-14 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
            {remedies.map((remedy) => {
              const card: RemedyCardData = {
                id: remedy.id,
                name: remedy.name,
                tagline: remedy.tagline,
                description: remedy.description,
                relatedName: remedy.service.name,
                relatedHref: `/services/${remedy.service.slug}/`,
              };
              return (
                <StaggerItem key={remedy.id} className="w-[82%] shrink-0 snap-center sm:w-auto">
                  <RemedyFlipCard
                    card={card}
                    labels={{ reveal: dict.remedies.reveal, back: dict.remedies.back, related: dict.remedies.related }}
                    locale={locale}
                  />
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        )}

        {content.cta ? (
          <Reveal className="mt-12 text-center">
            <ButtonLink href={content.cta.href} locale={locale} variant="secondary" size="lg">
              {content.cta.label}
            </ButtonLink>
          </Reveal>
        ) : null}
      </Container>
    </section>
  );
}
