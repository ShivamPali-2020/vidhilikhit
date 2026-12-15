import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { InsightsPage } from "@/components/dashboard/insights/InsightsPage";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().insights.title };

/** Consultation names by slug, hidden ones and combos too (old bookings may hold one). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** How the practice is doing: bookings, money (owners), clients, the website, plans and payment problems. */
export default function DashboardInsightsPage() {
  return <InsightsPage serviceNames={serviceNames} />;
}
