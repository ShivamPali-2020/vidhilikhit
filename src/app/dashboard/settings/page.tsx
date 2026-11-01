import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";
import { SettingsPage } from "@/components/dashboard/settings/SettingsPage";

export const metadata: Metadata = { title: getDashboardContent().settings.title };

/** Business details and social profiles (published to the website), and the Google Calendar connection (owners only). */
export default function DashboardSettingsPage() {
  return (
    <OwnerOnly>
      <SettingsPage />
    </OwnerOnly>
  );
}
