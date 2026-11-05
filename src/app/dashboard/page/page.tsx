import type { Metadata } from "next";
import { PageSections } from "@/components/dashboard/content/PageSections";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";

export const metadata: Metadata = { title: getDashboardContent().pages.title };

/** One page's sections (`?page=`): shown or hidden, and their order. */
export default function DashboardPageSectionsPage() {
  return <PageSections />;
}
