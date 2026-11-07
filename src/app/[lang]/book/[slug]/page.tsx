import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingPage } from "@/components/section/booking/BookingPage";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import { isFeatureOn } from "@/config/features.config";
import { isLocale } from "@/config/i18n.config";
import { getService, getServices } from "@/lib/catalog/get-catalog";
import { getPageContent } from "@/lib/content/get-page-content";
import { fillTemplate } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { buildPageMetadata } from "@/lib/seo/metadata";
import type { Locale, Service } from "@/types";

/** Only the consultations on the site can be booked. */
export const dynamicParams = false;

/** One booking page per consultation shown on the site, in every language. */
export function generateStaticParams() {
  return getServices("en").map((service) => ({ slug: service.slug }));
}

/** The consultation, or a 404 (also while online booking is switched off). */
const load = (lang: string, slug: string): { locale: Locale; service: Service } => {
  if (!isLocale(lang) || !isFeatureOn("booking")) notFound();
  const service = getService(lang, slug);
  if (!service) notFound();
  return { locale: lang, service };
};

export async function generateMetadata({ params }: PageProps<"/[lang]/book/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const { locale, service } = load(lang, slug);
  const { meta } = await getPageContent("book", locale);
  const metadata = buildPageMetadata(locale, `/book/${slug}/`, { ...meta, title: fillTemplate(meta.title, { service: service.name }) });
  // A step in a purchase, not a page to find in search.
  return { ...metadata, robots: { index: false, follow: false } };
}

/** Booking a consultation: time, details, contact, then payment (the gateway's window). */
export default async function BookServicePage({ params }: PageProps<"/[lang]/book/[slug]">) {
  const { lang, slug } = await params;
  const { locale, service } = load(lang, slug);
  const [page, dict] = await Promise.all([getPageContent("book", locale), getDictionary(locale)]);
  const content = bookingSchema.parse(page.sections.booking);

  return (
    <BookingPage
      service={service}
      content={content}
      breadcrumbs={{
        label: dict.a11y.breadcrumb,
        items: [
          { label: dict.nav.home, href: "/" },
          { label: dict.nav.services, href: "/services/" },
          // A combo has no page of its own.
          ...(service.combo ? [] : [{ label: service.name, href: `/services/${service.slug}/` }]),
          { label: page.meta.breadcrumb ?? page.meta.title },
        ],
      }}
      locale={locale}
      dict={dict}
    />
  );
}
