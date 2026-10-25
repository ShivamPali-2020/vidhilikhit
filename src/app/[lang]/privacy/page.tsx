import { createSectionPage } from "@/components/common/page/create-section-page";
import { legalPageConfig } from "@/config/pages/legal.config";

/** Privacy policy. */
const page = createSectionPage({ page: "privacy", path: "/privacy/", config: legalPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
