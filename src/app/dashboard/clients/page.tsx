import type { Metadata } from "next";
import { ClientsPage } from "@/components/dashboard/clients/ClientsPage";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";

export const metadata: Metadata = { title: getDashboardContent().clients.title };

/** Everyone who booked. */
export default function DashboardClientsPage() {
  return <ClientsPage />;
}
