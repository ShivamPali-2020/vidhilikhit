import { ButtonLink } from "@/components/common/Button";
import { Container } from "@/components/common/Container";
import { Reveal } from "@/components/common/motion/Reveal";
import { SectionHeading } from "@/components/common/SectionHeading";
import { serviceCategories } from "@/config/services.config";
import { formatDuration, serviceBookingHref, serviceBookingLabel } from "@/lib/booking";
import { getServices, getServicesCatalog } from "@/lib/catalog/get-catalog";
import { formatInr } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { ConsultationsContent, SectionProps } from "@/types";
import { ConsultationExplorer } from "./ConsultationExplorer";
import type { ConsultationCardData, ConsultationLabels } from "./types";

/**
 * The consultations, as filterable cards with price, length and a "What you
 * get" reveal. Prepares everything on the server and hands plain data to the
 * interactive `ConsultationExplorer`.
 */
export async function Consultations({ id, content, variant, locale }: SectionProps<ConsultationsContent>) {
  const dict = await getDictionary(locale);
  const services = getServices(locale);
  const { categories } = getServicesCatalog(locale);

  const cards: ConsultationCardData[] = services.map((service) => ({
    slug: service.slug,
    name: service.name,
    summary: service.summary,
    includes: service.includes,
    icon: service.icon,
    categories: service.categories,
    featured: "featured" in service && service.featured === true,
    price: formatInr(service.priceInr, locale),
    duration: formatDuration(service.durationMinutes, dict),
    bookHref: serviceBookingHref(service, locale, dict),
    detailHref: `/services/${service.slug}/`,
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
  };

  // Only offer chips for life areas that have at least one consultation.
  const usedCategories = serviceCategories.filter((category) =>
    cards.some((card) => card.categories.includes(category)),
  );

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 py-20 md:py-24">
      <Container>
        <SectionHeading
          id={`${id}-title`}
          eyebrow={content.eyebrow}
          title={content.title}
          subtitle={content.subtitle}
        />
        <ConsultationExplorer
          cards={cards}
          labels={labels}
          categories={content.showFilters ? usedCategories : []}
          layout={variant === "grid" ? "grid" : "carousel"}
          limit={content.limit}
          locale={locale}
        />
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
