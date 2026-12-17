import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/common/JsonLd";
import { SectionRenderer } from "@/components/common/SectionRenderer";
import { ServiceDetail } from "@/components/section/service-detail/ServiceDetail";
import { isLocale } from "@/config/i18n.config";
import { servicePageConfig } from "@/config/pages/service.config";
import { getService, getSingleServices, getServicesCatalog } from "@/lib/catalog/get-catalog";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { breadcrumbJsonLd, serviceJsonLd } from "@/lib/seo/json-ld";
import { buildPageMetadata, extendDescription } from "@/lib/seo/metadata";
import { formatDuration } from "@/lib/booking";
import type { Breadcrumbs, Locale, Service } from "@/types";

/** Only the consultations on the site exist (hidden ones are left out). */
export const dynamicParams = false;

/** One page per consultation shown on the site, in every language (the language comes from the parent layout). */
export function generateStaticParams() {
  return getSingleServices("en").map((service) => ({ slug: service.slug }));
}

/** Looks up the consultation or 404s. */
const load = (lang: string, slug: string): { locale: Locale; service: Service } => {
  if (!isLocale(lang)) notFound();
  const service = getService(lang, slug);
  // A combo has no page of its own.
  if (!service || service.combo) notFound();
  return { locale: lang, service };
};

/** Up to three other consultations, those sharing a life area first. */
const relatedTo = (service: Service, all: Service[]): Service[] =>
  all
    .filter((other) => other.slug !== service.slug)
    .map((other) => ({
      other,
      shared: other.categories.filter((category) => (service.categories as readonly string[]).includes(category)).length,
    }))
    .sort((a, b) => b.shared - a.shared)
    .slice(0, 3)
    .map(({ other }) => other);

export async function generateMetadata({ params }: PageProps<"/[lang]/services/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const { locale, service } = load(lang, slug);
  const [{ meta }, dict] = await Promise.all([getPageContent("service", locale), getDictionary(locale)]);
  const more = meta.descriptionMore ? fillTemplate(meta.descriptionMore, { duration: formatDuration(service.durationMinutes, dict) }) : undefined;
  return buildPageMetadata(locale, `/services/${slug}/`, {
    title: fillTemplate(meta.title, { service: service.name }),
    // The card's summary, with the session's length after it when that still fits (docs/seo/SKILL.md → Descriptions).
    description: extendDescription(service.summary, more),
  });
}

/** A consultation's page: details from the services catalog, then the shared sections. */
export default async function ServicePage({ params }: PageProps<"/[lang]/services/[slug]">) {
  const { lang, slug } = await params;
  const { locale, service } = load(lang, slug);
  const [content, dict] = await Promise.all([getPageContent("service", locale), getDictionary(locale)]);
  const path = `/services/${slug}/`;

  const breadcrumbs: Breadcrumbs = {
    label: dict.a11y.breadcrumb,
    items: [
      { label: dict.nav.home, href: "/" },
      { label: dict.nav.services, href: "/services/" },
      { label: service.name },
    ],
  };

  return (
    <>
      <JsonLd data={[breadcrumbJsonLd(locale, breadcrumbs.items, path), serviceJsonLd(locale, service)]} />
      <ServiceDetail
        service={service}
        related={relatedTo(service, getSingleServices(locale))}
        categories={getServicesCatalog(locale).categories}
        breadcrumbs={breadcrumbs}
        locale={locale}
        dict={dict}
      />
      <SectionRenderer sections={servicePageConfig.sections} content={content.sections} locale={locale} />
    </>
  );
}
