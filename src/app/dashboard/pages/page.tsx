import type { Metadata } from "next";
import { PagesList } from "@/components/dashboard/content/PagesList";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";

export const metadata: Metadata = { title: getDashboardContent().pages.title };

/** Every website page whose words can be edited. */
export default function DashboardPagesPage() {
  return <PagesList />;
}
