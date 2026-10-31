import { DashboardHome } from "@/components/dashboard/DashboardHome";
import { getServices } from "@/lib/catalog/get-catalog";

/** Consultation names by slug (the dashboard is in English). */
const serviceNames = Object.fromEntries(getServices("en").map((service) => [service.slug, service.name]));

/** The dashboard's home: requests to confirm, today's and tomorrow's sessions, Google Calendar. */
export default function DashboardPage() {
  return <DashboardHome serviceNames={serviceNames} />;
}
