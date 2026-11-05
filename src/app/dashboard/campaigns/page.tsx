import type { Metadata } from "next";
import { CampaignsPage } from "@/components/dashboard/campaigns/CampaignsPage";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";

export const metadata: Metadata = { title: getDashboardContent().campaigns.title };

/** Marketing emails and who said yes to them (owners only). */
export default function DashboardCampaignsPage() {
  return (
    <OwnerOnly>
      <CampaignsPage />
    </OwnerOnly>
  );
}
