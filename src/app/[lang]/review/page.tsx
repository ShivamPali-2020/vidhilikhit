import { notFound } from "next/navigation";
import { createSectionPage } from "@/components/common/page/create-section-page";
import { isFeatureOn } from "@/config/features.config";
import { reviewPageConfig } from "@/config/pages/review.config";

/** Share your experience: the review form (kept out of search results; reviews show on `/reviews/`). */
const page = createSectionPage({ page: "review", path: "/review/", config: reviewPageConfig, noindex: true });

export const generateMetadata = page.generateMetadata;

export default async function ReviewPage(props: Parameters<typeof page.Page>[0]) {
  if (!isFeatureOn("reviews")) notFound();
  return page.Page(props);
}
