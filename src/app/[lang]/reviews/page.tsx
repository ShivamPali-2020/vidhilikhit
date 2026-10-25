import { createSectionPage } from "@/components/common/page/create-section-page";
import { reviewsPageConfig } from "@/config/pages/reviews.config";

/** Reviews: every approved client review. */
const page = createSectionPage({ page: "reviews", path: "/reviews/", config: reviewsPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
