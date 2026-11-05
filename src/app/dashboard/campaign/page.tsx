import type { Metadata } from "next";
import { CampaignEditor } from "@/components/dashboard/campaigns/CampaignEditor";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { OwnerOnly } from "@/components/dashboard/DashboardShell";

export const metadata: Metadata = { title: getDashboardContent().campaigns.title };

/** One campaign (`?id=`): write, test, send or schedule it (owners only). */
export default function DashboardCampaignPage() {
  return (
    <OwnerOnly>
      <CampaignEditor />
    </OwnerOnly>
  );
}
