import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { LivePage } from "@/components/dashboard/live/LivePage";
import { INSIGHTS_ON } from "@/config/features.config";
import { getServiceConfigs, getServicesCatalog } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().live.title };

/** Consultation names by slug, hidden ones and combos too (a visitor may be on any page). */
const catalog = getServicesCatalog("en").items;
const serviceNames = Object.fromEntries(getServiceConfigs().map((service) => [service.slug, catalog[service.slug]?.name ?? service.slug]));

/** Who's on the website now, and recent visitors, each opening their journey. Not found while Insights is switched off (`INSIGHTS_ON`). */
export default function DashboardLivePage() {
  if (!INSIGHTS_ON) notFound();
  return <LivePage serviceNames={serviceNames} />;
}
