import type { Metadata } from "next";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";
import { TeamPage } from "@/components/dashboard/team/TeamPage";

export const metadata: Metadata = { title: getDashboardContent().team.title };

/** Who can open the dashboard, and who gets booking emails. */
export default function DashboardTeamPage() {
  return <TeamPage />;
}
