import { Clock, Layers, ShieldCheck, Video } from "lucide-react";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { Container } from "@/components/common/Container";
import { Eyebrow } from "@/components/common/Eyebrow";
import { OfferPrice } from "@/components/common/offers/OfferPrice";
import { ServiceIcon } from "@/components/common/ServiceIcon";
import { StarField } from "@/components/common/StarField";
import { comboChecklist, formatDuration, whatsappHref } from "@/lib/booking";
import { fillTemplate, formatInr } from "@/lib/format";
import type { Breadcrumbs as BreadcrumbsData, Locale, Service, UiDictionary } from "@/types";
import type { BookingContent } from "./booking.schema";
import { BookingFlowLazy } from "./BookingFlow.lazy";

type BookingPageProps = {
  service: Service;
  content: BookingContent;
  breadcrumbs: BreadcrumbsData;
  locale: Locale;
  dict: UiDictionary;
};

/**
 * The booking page (`/book/<slug>/`): a short header with the consultation's
 * price and length, then the booking steps (`BookingFlow`, loaded in its own
 * chunk). Everything about times, holds and payment happens in the flow.
 */
export function BookingPage({ service, content, breadcrumbs, locale, dict }: BookingPageProps) {
  const price = formatInr(service.priceInr, locale);
  const duration = formatDuration(service.durationMinutes, dict);
  const help = whatsappHref(
    [fillTemplate(dict.booking.whatsappMessage, { service: service.name, duration, price }), comboChecklist(service, locale, dict)].filter(Boolean).join(" "),
  );

  return (
    <section className="relative isolate pb-20 pt-28 md:pb-28 md:pt-36">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] bg-[radial-gradient(60%_70%_at_80%_0%,rgb(var(--c-accent)/0.16),transparent_70%)]"
      />
      <StarField className="-z-10 h-[30rem] opacity-60" />
      <Container>
        <Breadcrumbs {...breadcrumbs} locale={locale} className="motion-safe:animate-rise" />
        <div className="mt-6 flex items-start gap-4 md:mt-8 md:gap-5">
          {service.combo ? (
            // A combo: the indigo-and-gold mark it has everywhere, with how many consultations it holds.
            <span
              aria-hidden
              className="relative hidden size-16 shrink-0 place-items-center rounded-3xl bg-brand-indigo text-brand-gold shadow-[0_0_50px_-12px_rgb(var(--c-accent)/0.7)] ring-2 ring-brand-gold/50 sm:grid"
            >
              <Layers className="size-8" />
              <span className="absolute -bottom-2 -right-2 rounded-full bg-brand-gold px-1.5 py-0.5 text-[11px] font-bold leading-none text-brand-indigo">
                {fillTemplate(dict.services.combo.inOne, { count: service.combo.consultations })}
              </span>
            </span>
          ) : (
            <span
              aria-hidden
              className="hidden size-16 shrink-0 place-items-center rounded-3xl border border-accent-ink/30 bg-surface shadow-[0_0_50px_-12px_rgb(var(--c-accent)/0.6)] sm:grid"
            >
              <ServiceIcon name={service.icon} className="size-8 text-accent-ink" />
            </span>
          )}
          <div className="min-w-0">
            <Eyebrow className="motion-safe:animate-rise motion-safe:[animation-delay:60ms]">{content.eyebrow}</Eyebrow>
            <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:120ms] md:text-5xl">
              {fillTemplate(content.title, { service: service.name })}
            </h1>
            <p className="mt-3 max-w-2xl text-pretty text-muted motion-safe:animate-rise motion-safe:[animation-delay:180ms] md:text-lg">
              {content.intro}
            </p>
            <ul className="mt-5 flex flex-wrap gap-2 text-sm motion-safe:animate-rise motion-safe:[animation-delay:240ms]">
              <li className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-semibold text-fg">
                <OfferPrice slug={service.slug} priceInr={service.priceInr} locale={locale} labels={dict.offers} layout="inline" worthInr={service.combo?.worthInr ?? null} />
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-fg">
                <Clock className="size-4 text-accent-ink" aria-hidden />
                {duration}
              </li>
              {service.combo ? (
                <li className="inline-flex items-center gap-1.5 rounded-full bg-brand-indigo px-3 py-1.5 font-semibold text-brand-gold ring-1 ring-brand-gold/50">
                  <Layers className="size-4" aria-hidden />
                  {dict.services.combo.badge} · {fillTemplate(dict.services.combo.consultations, { count: service.combo.consultations })}
                </li>
              ) : null}
              <li className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-fg">
                <Video className="size-4 text-accent-ink" aria-hidden />
                {content.summary.online}
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-600/10 px-3 py-1.5 text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="size-4" aria-hidden />
                {content.summary.charged}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 md:mt-14">
          <BookingFlowLazy
            service={{
              slug: service.slug,
              name: service.name,
              durationMinutes: service.durationMinutes,
              priceInr: service.priceInr,
              asks: service.asks,
              ...(service.combo ? { combo: service.combo } : {}),
              ...(!service.combo && service.questions?.length ? { questions: service.questions } : {}),
            }}
            content={content}
            formLabels={dict.tools.form}
            phoneLabels={dict.phone}
            durationLabel={duration}
            helpHref={help}
            offerLabels={dict.offers}
            locale={locale}
          />
        </div>
      </Container>
    </section>
  );
}
