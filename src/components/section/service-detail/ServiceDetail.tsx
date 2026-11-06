import { ArrowRight, ArrowUpRight, Check, ClipboardList, Clock, Video } from "lucide-react";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Eyebrow } from "@/components/common/Eyebrow";
import { LocalizedLink } from "@/components/common/LocalizedLink";
import { Logo } from "@/components/common/logo/Logo";
import { OfferPrice } from "@/components/common/offers/OfferPrice";
import { SaleBookLink } from "@/components/common/offers/SaleBookLink";
import { Reveal } from "@/components/common/motion/Reveal";
import { StaggerGroup, StaggerItem } from "@/components/common/motion/Stagger";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { StarField } from "@/components/common/StarField";
import { isFeatureOn } from "@/config/features.config";
import { formatDuration, serviceBookingHref, serviceBookingLabel } from "@/lib/booking";
import type { Breadcrumbs as BreadcrumbsData, Locale, Service, ServicesCatalog, UiDictionary } from "@/types";

type ServiceDetailProps = {
  service: Service;
  /** Other consultations to suggest (same life area first). */
  related: Service[];
  categories: ServicesCatalog["categories"];
  breadcrumbs: BreadcrumbsData;
  locale: Locale;
  dict: UiDictionary;
};

/**
 * The top of a consultation's page, built from the services catalog: hero
 * with price and length, description, "What you get" and "Keep ready" in a
 * sticky booking card, and related consultations. The shared sections
 * (journey, FAQ, call to action) follow from `service.config.ts`.
 */
export function ServiceDetail({ service, related, categories, breadcrumbs, locale, dict }: ServiceDetailProps) {
  const duration = formatDuration(service.durationMinutes, dict);
  const bookHref = serviceBookingHref(service, locale, dict);
  // While a sale runs, "Book on WhatsApp" asks for its price.
  const sale = {
    slug: service.slug,
    priceInr: service.priceInr,
    service: service.name,
    duration,
    template: dict.booking.whatsappOffer,
    free: dict.offers.free,
    locale,
  };
  // Booking online stays on the site; WhatsApp opens elsewhere.
  const BookIcon = isFeatureOn("booking") ? ArrowRight : ArrowUpRight;

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-border/60 pb-16 pt-28 md:pb-24 md:pt-36">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_80%_10%,rgb(var(--c-accent)/0.18),transparent_70%)]"
        />
        <StarField className="-z-10 opacity-70" />
        <Container>
          <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise" />
          <div className="mt-8 grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <Eyebrow className="motion-safe:animate-rise motion-safe:[animation-delay:60ms]">
                {service.categories.map((category) => categories[category]).join(" · ")}
              </Eyebrow>
              <h1 className="mt-3 text-balance font-display text-[2.125rem] font-semibold leading-[1.12] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:120ms] sm:text-5xl md:text-[3.25rem]">
                {service.name}
              </h1>
              <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted motion-safe:animate-rise motion-safe:[animation-delay:180ms]">
                {service.summary}
              </p>
              <dl className="mt-8 flex flex-wrap gap-3 motion-safe:animate-rise motion-safe:[animation-delay:240ms]">
                <div className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <dt className="text-xs text-muted">{dict.services.price}</dt>
                  <dd>
                    <OfferPrice
                      slug={service.slug}
                      priceInr={service.priceInr}
                      locale={locale}
                      labels={dict.offers}
                      className="font-display text-2xl font-semibold text-fg"
                    />
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <dt className="text-xs text-muted">{dict.services.length}</dt>
                  <dd className="flex items-center gap-1.5 font-display text-2xl font-semibold text-fg">
                    <Clock className="size-4 text-accent-ink" aria-hidden />
                    {duration}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <dt className="text-xs text-muted">{dict.services.mode}</dt>
                  <dd className="flex items-center gap-1.5 font-display text-2xl font-semibold text-fg">
                    <Video className="size-4 text-accent-ink" aria-hidden />
                    {dict.services.online}
                  </dd>
                </div>
              </dl>
              <div className="mt-8 flex flex-col gap-3 motion-safe:animate-rise motion-safe:[animation-delay:300ms] sm:flex-row">
                <SaleBookLink href={bookHref} locale={locale} size="lg" sale={sale}>
                  {serviceBookingLabel(dict)}
                  <BookIcon className="size-4" aria-hidden />
                </SaleBookLink>
                <ButtonLink href="/services/" locale={locale} size="lg" variant="secondary">
                  {dict.services.allConsultations}
                </ButtonLink>
              </div>
            </div>

            {/* Medallion: the consultation's icon inside the turning mandala. */}
            <div aria-hidden className="relative mx-auto hidden aspect-square w-full max-w-sm motion-safe:animate-rise motion-safe:[animation-delay:200ms] lg:block">
              <div className="absolute inset-0 opacity-30 dark:opacity-25">
                <Logo variant="mark" markClassName="text-brand-gold" className="w-full motion-safe:animate-orbit-slow" />
              </div>
              <div className="absolute inset-[30%] flex items-center justify-center rounded-full border border-accent-ink/30 bg-surface shadow-[0_0_80px_-10px_rgb(var(--c-accent)/0.5)]">
                <ServiceIcon name={service.icon} className="size-16 text-accent-ink" />
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 md:py-24">
        <Container className="grid gap-12 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <Reveal>
            <h2 className="font-display text-3xl font-semibold text-fg md:text-4xl">{dict.services.about}</h2>
            {service.description.map((paragraph) => (
              <p key={paragraph} className="mt-5 text-pretty text-lg leading-relaxed text-muted">
                {paragraph}
              </p>
            ))}
          </Reveal>

          <Reveal delay={0.1} className="lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
              <h2 className="font-display text-2xl font-semibold text-fg">{dict.services.whatYouGet}</h2>
              <ul className="mt-4 space-y-3">
                {service.includes.map((item) => (
                  <li key={item} className="flex gap-3 text-fg">
                    <Check className="mt-1 size-4 shrink-0 text-accent-ink" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <h2 className="mt-8 flex items-center gap-2 font-display text-xl font-semibold text-fg">
                <ClipboardList className="size-5 text-accent-ink" aria-hidden />
                {dict.services.keepReady}
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted marker:text-accent-ink">
                {service.keepReady.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-6">
                <p className="flex min-w-0 flex-col items-start">
                  <OfferPrice
                    slug={service.slug}
                    priceInr={service.priceInr}
                    locale={locale}
                    labels={dict.offers}
                    className="block font-display text-3xl font-semibold text-fg"
                  />
                  <span className="text-sm text-muted">{duration}</span>
                </p>
                <SaleBookLink href={bookHref} locale={locale} sale={sale}>
                  {dict.services.bookShort}
                  <BookIcon className="size-4" aria-hidden />
                </SaleBookLink>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {related.length > 0 ? (
        <section aria-labelledby="related-title" className="bg-subtle py-16 md:py-20">
          <Container>
            <h2 id="related-title" className="font-display text-3xl font-semibold text-fg">
              {dict.services.related}
            </h2>
            <StaggerGroup className="mt-8 grid gap-4 md:grid-cols-3">
              {related.map((item) => (
                <StaggerItem key={item.slug}>
                  <LocalizedLink
                    href={`/services/${item.slug}/`}
                    locale={locale}
                    className="group flex h-full items-center gap-4 rounded-3xl border border-border bg-surface p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent-ink/50"
                  >
                    <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-subtle text-accent-ink ring-1 ring-border">
                      <ServiceIcon name={item.icon} className="size-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-fg">{item.name}</span>
                      <span className="text-sm text-muted">
                        <OfferPrice slug={item.slug} priceInr={item.priceInr} locale={locale} labels={dict.offers} layout="inline" /> ·{" "}
                        {formatDuration(item.durationMinutes, dict)}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-accent-ink transition-transform group-hover:translate-x-1" aria-hidden />
                  </LocalizedLink>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </Container>
        </section>
      ) : null}
    </>
  );
}
