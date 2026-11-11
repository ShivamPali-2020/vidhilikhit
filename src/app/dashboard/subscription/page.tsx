import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { SubscriptionDetail } from "@/components/dashboard/plans/SubscriptionDetail";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().plans.title };

/** Consultation names by slug, hidden ones too (a plan may cover one). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** One client's plan (`?id=`). */
export default function DashboardSubscriptionPage() {
  return <SubscriptionDetail serviceNames={serviceNames} />;
}
