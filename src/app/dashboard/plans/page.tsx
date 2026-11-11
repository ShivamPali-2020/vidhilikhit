import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { PlansPage } from "@/components/dashboard/plans/PlansPage";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().plans.title };

/** Consultation names by slug, hidden ones too (a plan may hold one). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** Clients with plans, and (owners) the plans themselves. */
export default function DashboardPlansPage() {
  return <PlansPage serviceNames={serviceNames} />;
}
