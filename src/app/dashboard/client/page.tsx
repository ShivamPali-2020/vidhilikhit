import type { Metadata } from "next";
import { ClientDetail } from "@/components/dashboard/clients/ClientDetail";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().clients.title };

/** Consultation names by slug, hidden ones included (old bookings may be for them). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** One client (`?email=`). */
export default function DashboardClientPage() {
  return <ClientDetail serviceNames={serviceNames} />;
}
