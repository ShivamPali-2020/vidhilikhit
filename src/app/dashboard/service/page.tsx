import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { ServiceEditor, type CardPreviewLabels } from "@/components/dashboard/services/ServiceEditor";
import { i18nConfig } from "@/config/i18n.config";
import { getServicesCatalog } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import { serviceBookingLabel } from "@/lib/booking";
import type { Locale } from "@/types";

export const metadata: Metadata = { title: getDashboardContent().services.title };

/** The website's own card labels in each language, for the editor's live preview. */
const previewLabels = async (): Promise<Record<Locale, CardPreviewLabels>> =>
  Object.fromEntries(
    await Promise.all(
      i18nConfig.locales.map(async (locale) => {
        const dict = await getDictionary(locale);
        const labels: CardPreviewLabels = {
          card: {
            categories: getServicesCatalog(locale).categories,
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
          },
          duration: dict.services.duration,
        };
        return [locale, labels] as const;
      }),
    ),
  ) as Record<Locale, CardPreviewLabels>;

/** One consultation's details and words (`?slug=`), or a new one (`?new=1`). */
export default async function DashboardServicePage() {
  return <ServiceEditor previews={await previewLabels()} />;
}
