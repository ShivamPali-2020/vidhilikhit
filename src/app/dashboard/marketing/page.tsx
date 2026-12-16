import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { MarketingPage } from "@/components/dashboard/marketing/MarketingPage";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().marketing.title };

/** The consultations' English names, for New link's "A consultation" step. */
const services = getServices("en").map((service) => ({ slug: service.slug, name: service.name }));

/** Saved links and what each brought (owners and the team; money and email campaigns for owners only). */
export default function DashboardMarketingPage() {
  return <MarketingPage services={services} />;
}
