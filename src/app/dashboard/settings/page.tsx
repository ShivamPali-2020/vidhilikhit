import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { SettingsPage } from "@/components/dashboard/settings/SettingsPage";

export const metadata: Metadata = { title: getDashboardContent().settings.title };

/** Business details and social profiles (published to the website), and the Google Calendar connection. */
export default function DashboardSettingsPage() {
  return <SettingsPage />;
}
