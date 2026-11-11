import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";
import { PlanEditor, type PlanPreviewLabels, type PlanService } from "@/components/dashboard/plans/PlanEditor";
import { i18nConfig } from "@/config/i18n.config";
import { getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { Locale } from "@/types";

export const metadata: Metadata = { title: getDashboardContent().plan.newTitle };

/** One plan (`?id=`), or a new one (`?new=1`), with the consultations it can hold and the website's words for its preview (owners only). */
export default async function DashboardPlanPage() {
  const services: PlanService[] = getServices("en").map((service) => ({ slug: service.slug, name: service.name, priceInr: service.priceInr, combo: Boolean(service.combo) }));
  const previews = Object.fromEntries(
    await Promise.all(
      i18nConfig.locales.map(async (locale): Promise<[Locale, PlanPreviewLabels]> => {
        const dict = await getDictionary(locale);
        return [locale, { plans: dict.plans, offers: dict.offers, names: Object.fromEntries(getServices(locale).map((service) => [service.slug, service.name])) }];
      }),
    ),
  ) as Record<Locale, PlanPreviewLabels>;
  return (
    <OwnerOnly>
      <PlanEditor services={services} previews={previews} />
    </OwnerOnly>
  );
}
