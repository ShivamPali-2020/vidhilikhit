import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { LinkStoryPage } from "@/components/dashboard/marketing/LinkStoryPage";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().marketing.title };

/** The consultations' English names, for pages, bookings and Edit. */
const services = getServices("en").map((service) => ({ slug: service.slug, name: service.name }));

/** One link's story (`?id=`): owners and the team; an email campaign's for owners. */
export default function DashboardMarketingLinkPage() {
  return <LinkStoryPage services={services} />;
}
