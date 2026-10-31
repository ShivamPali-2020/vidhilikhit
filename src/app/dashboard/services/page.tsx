import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { ServicesPage } from "@/components/dashboard/services/ServicesPage";

export const metadata: Metadata = { title: getDashboardContent().services.title };

/** The consultations: order, visibility, featured, and links to edit each. */
export default function DashboardServicesPage() {
  return <ServicesPage />;
}
