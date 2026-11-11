import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Eyebrow } from "@/components/common/Eyebrow";
import { Reveal } from "@/components/common/motion/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { isFeatureOn } from "@/config/features.config";
import { serviceCategories } from "@/config/services.config";
import { comboChecklist, formatDuration, serviceBookingHref, serviceBookingLabel } from "@/lib/booking";
import { comboCardInfo, partNamesOf } from "@/lib/combos/card";
import { getServices, getServicesCatalog } from "@/lib/catalog/get-catalog";
import { getPageContent } from "@/lib/content/get-page-content";
import { formatInr } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils/cn";
import type { ConsultationsContent, SectionProps } from "@/types";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import { ConsultationExplorer } from "./ConsultationExplorer";
import type { PlanByEmailLabels } from "./PlanByEmailDialog";
import { SubscriptionsBand } from "./SubscriptionsBand";
import type { ConsultationCardData, ConsultationLabels } from "./types";

/**
 * The consultations, as filterable cards with price, length and a "What you
 * get" reveal. Prepares everything on the server and hands plain data to the
 * interactive `ConsultationExplorer`. With `pageTitle` it opens the page: its
 * title is the `<h1>` and everything sits closer together.
 */
export async function Consultations({ id, content, variant, locale }: SectionProps<ConsultationsContent>) {
  const [dict, bookingPage] = await Promise.all([getDictionary(locale), getPageContent("book", locale)]);
  const services = getServices(locale);
  const { categories, items } = getServicesCatalog(locale);
  // Labels for the no-login "Book free with your plan" dialog (booking page content + the ui dictionary).
  const booking = bookingSchema.parse(bookingPage.sections.booking);
  const planCredit: PlanByEmailLabels = {
    labels: dict.booking.planCredit,
    formLabels: dict.tools.form,
    phoneLabels: dict.phone,
    timeLabels: booking.time,
    detailLabels: { required: booking.details.required, optional: booking.details.optional, filled: booking.details.filled, address: booking.details.address, question: booking.details.question, note: booking.details.note },
  };
  // Consultation names by slug (hidden ones too - a plan line may name one), for the plans band.
  const serviceNames = Object.fromEntries(Object.entries(items).map(([slug, item]) => [slug, item.name]));

  const cards: ConsultationCardData[] = services.map((service) => ({
    slug: service.slug,
    name: service.name,
    summary: service.summary,
    includes: service.includes,
    icon: service.icon,
    categories: service.categories,
    featured: "featured" in service && service.featured === true,
    priceInr: service.priceInr,
    price: formatInr(service.priceInr, locale),
    duration: formatDuration(service.durationMinutes, dict),
    bookHref: serviceBookingHref(service, locale, dict),
    // A combo has no page of its own: everything is on its card.
    detailHref: service.combo ? null : `/services/${service.slug}/`,
    ...(service.combo
      ? {
          combo: comboCardInfo(service.combo, service.priceInr, locale, dict.services.combo, partNamesOf(service.combo, services)),
          whatsappExtra: comboChecklist(service, locale, dict) || undefined,
        }
      : {}),
  }));

  const labels: ConsultationLabels = {
    categories,
    filter: dict.services.filter,
    whatYouGet: dict.services.whatYouGet,
    showLess: dict.services.showLess,
    details: dict.services.details,
    book: serviceBookingLabel(dict),
    bookShort: dict.services.bookShort,
    featured: dict.services.featured,
    offers: dict.offers,
    whatsappOffer: dict.booking.whatsappOffer,
    combo: dict.services.combo,
  };

  // Only offer chips for life areas that have at least one consultation.
  const usedCategories = serviceCategories.filter((category) =>
    cards.some((card) => card.categories.includes(category)),
  );

  const opening = content.pageTitle;

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-24", opening ? "relative isolate pb-20 pt-4 md:pb-24 md:pt-10" : "py-20 md:py-24")}
    >
      {opening ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-24 -z-10 h-[30rem] bg-[radial-gradient(60%_70%_at_85%_0%,rgb(var(--c-accent)/0.16),transparent_70%)]"
        />
      ) : null}
      <Container>
        {opening ? (
          // The page's title, shown before JavaScript loads (CSS entrance; the <h1> slides without fading, for LCP).
          <div className="max-w-3xl">
            {content.eyebrow ? <Eyebrow className="motion-safe:animate-rise">{content.eyebrow}</Eyebrow> : null}
            <h1
              id={`${id}-title`}
              className="mt-2 text-balance font-display text-[2rem] font-semibold leading-[1.12] tracking-tight text-fg motion-safe:animate-settle motion-safe:[animation-delay:60ms] sm:text-5xl md:mt-3"
            >
              {content.title}
            </h1>
            {content.subtitle ? (
              <p className="mt-3 max-w-2xl text-pretty text-base leading-relaxed text-muted motion-safe:animate-rise motion-safe:[animation-delay:120ms] md:mt-4 md:text-lg">
                {content.subtitle}
              </p>
            ) : null}
          </div>
        ) : (
          <SectionHeading id={`${id}-title`} eyebrow={content.eyebrow} title={content.title} subtitle={content.subtitle} />
        )}
        <ConsultationExplorer
          cards={cards}
          labels={labels}
          categories={content.showFilters ? usedCategories : []}
          layout={variant === "grid" ? "grid" : "carousel"}
          limit={content.limit}
          locale={locale}
          opening={opening}
          planCredit={planCredit}
        />
        {variant === "grid" ? (
          // Subscriptions - the third band, after singles and combos; hides itself when there are no shown plans.
          <SubscriptionsBand labels={dict.plans} offerLabels={dict.offers} names={serviceNames} locale={locale} phoneLabels={dict.phone} canBuy={isFeatureOn("booking")} />
        ) : null}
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
