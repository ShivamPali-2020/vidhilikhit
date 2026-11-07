import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { ComboEditor, type ComboPreviewLabels } from "@/components/dashboard/services/ComboEditor";
import { bookingSchema } from "@/components/section/booking/booking.schema";
import { getPublicEnv } from "@/config/env";
import { isFeatureOn } from "@/config/features.config";
import { i18nConfig } from "@/config/i18n.config";
import { serviceBookingLabel } from "@/lib/booking";
import { getServicesCatalog } from "@/lib/catalog/get-catalog";
import { getPageContent } from "@/lib/content/get-page-content";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { Locale } from "@/types";

export const metadata: Metadata = { title: getDashboardContent().services.combo.newTitle };

/** The website's own card and form words in each language, for the editor's live preview. */
const previewLabels = async (): Promise<Record<Locale, ComboPreviewLabels>> =>
  Object.fromEntries(
    await Promise.all(
      i18nConfig.locales.map(async (locale) => {
        const [dict, page] = await Promise.all([getDictionary(locale), getPageContent("book", locale)]);
        const book = bookingSchema.parse(page.sections.booking);
        const labels: ComboPreviewLabels = {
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
          combo: dict.services.combo,
          duration: dict.services.duration,
          fields: { form: dict.tools.form, required: book.details.required, optional: book.details.optional, filled: book.details.filled },
          formHint: book.details.comboHint,
        };
        return [locale, labels] as const;
      }),
    ),
  ) as Record<Locale, ComboPreviewLabels>;

/** One combo (`?slug=`), a new one (`?new=1`), or a copy of one (`?new=1&from=…`). */
export default async function DashboardComboPage() {
  // The link to share: its booking page once online booking is on; until then the Consultations page, where its card is.
  const site = getPublicEnv().siteUrl;
  return <ComboEditor previews={await previewLabels()} shareBase={isFeatureOn("booking") ? `${site}/book/` : null} servicesUrl={`${site}/services/`} />;
}
