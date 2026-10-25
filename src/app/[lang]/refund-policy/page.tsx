import { createSectionPage } from "@/components/common/page/create-section-page";
import { legalPageConfig } from "@/config/pages/legal.config";

/** Refund and cancellation policy. */
const page = createSectionPage({ page: "refund", path: "/refund-policy/", config: legalPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
