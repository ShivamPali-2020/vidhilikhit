import type { Metadata } from "next";
import { PagesList } from "@/components/dashboard/content/PagesList";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";

export const metadata: Metadata = { title: getDashboardContent().pages.title };

/** Which pages show on the website, and the pages whose sections can be changed. */
export default function DashboardPagesPage() {
  return <PagesList />;
}
