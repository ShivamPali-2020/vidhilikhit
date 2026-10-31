import type { Metadata } from "next";
import { AvailabilityPage } from "@/components/dashboard/availability/AvailabilityPage";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getServices } from "@/lib/catalog/get-catalog";

export const metadata: Metadata = { title: getDashboardContent().availability.title };

/** The consultations the preview can show times for (English names, featured first). */
const services = getServices("en")
  .map((service) => ({ slug: service.slug, name: service.name, durationMinutes: service.durationMinutes, featured: Boolean(service.featured) }))
  .sort((a, b) => Number(b.featured) - Number(a.featured))
  .map(({ slug, name, durationMinutes }) => ({ slug, name, durationMinutes }));

/** Hours, session rules and time off (read and saved in the browser, as the site is static). */
export default function DashboardAvailabilityPage() {
  return <AvailabilityPage services={services} />;
}
