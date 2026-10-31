import type { Metadata } from "next";
import { PageEditor } from "@/components/dashboard/content/PageEditor";
import { getDashboardContent } from "@/components/dashboard/dashboard.schema";

export const metadata: Metadata = { title: getDashboardContent().pages.title };

/** One page's words in each language (`?page=`), with a live preview. */
export default function DashboardPageEditorPage() {
  return <PageEditor />;
}
