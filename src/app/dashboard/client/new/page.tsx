import type { Metadata } from "next";
import { AddClient } from "@/components/dashboard/clients/AddClient";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { getDictionary } from "@/lib/i18n/dictionary";

export const metadata: Metadata = { title: getDashboardContent().clients.add.title };

/** Add client: someone the team knows of, saved so they're on the Clients list at once. */
export default async function DashboardAddClientPage() {
  const { tools } = await getDictionary("en");
  return <AddClient formLabels={tools.form} />;
}
