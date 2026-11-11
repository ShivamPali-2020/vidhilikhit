import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";
import { OfferEditor } from "@/components/dashboard/offers/OfferEditor";
import type { ConsultationCardData, ConsultationLabels } from "@/components/section/consultations/types";
import { formatDuration, serviceBookingHref, serviceBookingLabel } from "@/lib/booking";
import { getServices, getServicesCatalog } from "@/lib/catalog/get-catalog";
import { comboCardInfo, partNamesOf } from "@/lib/combos/card";
import { formatInr } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";

export const metadata: Metadata = { title: getDashboardContent().offers.title };

/** One offer (`?id=`), or a new one (`?new=1`), with the website's own cards for its preview (owners only). */
export default async function DashboardOfferPage() {
  const dict = await getDictionary("en");
  const services = getServices("en");
  const cards: ConsultationCardData[] = services.map((service) => ({
    slug: service.slug,
    name: service.name,
    summary: service.summary,
    includes: service.includes,
    icon: service.icon,
    categories: service.categories,
    featured: "featured" in service && service.featured === true,
    priceInr: service.priceInr,
    price: formatInr(service.priceInr, "en"),
    duration: formatDuration(service.durationMinutes, dict),
    bookHref: serviceBookingHref(service, "en", dict),
    detailHref: service.combo ? null : `/services/${service.slug}/`,
    ...(service.combo ? { combo: comboCardInfo(service.combo, service.priceInr, "en", dict.services.combo, partNamesOf(service.combo, services)) } : {}),
  }));
  const cardLabels: ConsultationLabels = {
    categories: getServicesCatalog("en").categories,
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
  return (
    <OwnerOnly>
      <OfferEditor cards={cards} cardLabels={cardLabels} />
    </OwnerOnly>
  );
}
