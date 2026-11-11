import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";
import { AssignPlan, type AssignPreviewLabels } from "@/components/dashboard/plans/AssignPlan";
import { i18nConfig } from "@/config/i18n.config";
import { getServiceConfigs, getServices } from "@/lib/catalog/get-catalog";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { Locale } from "@/types";

export const metadata: Metadata = { title: getDashboardContent().assign.title };

/** Consultation prices for the plan's Worth, and the website's words for the preview card (owners only). */
const prices = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, service.priceInr]));

/** Give a client a plan (`?plan=` starts with that plan). */
export default async function DashboardAssignPlanPage() {
  const previews = Object.fromEntries(
    await Promise.all(
      i18nConfig.locales.map(async (locale): Promise<[Locale, AssignPreviewLabels[Locale]]> => {
        const dict = await getDictionary(locale);
        return [locale, { plans: dict.plans, offers: dict.offers, names: Object.fromEntries(getServices(locale).map((service) => [service.slug, service.name])) }];
      }),
    ),
  ) as AssignPreviewLabels;
  return (
    <OwnerOnly>
      <AssignPlan prices={prices} previews={previews} />
    </OwnerOnly>
  );
}
