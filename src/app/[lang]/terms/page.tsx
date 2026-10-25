import { createSectionPage } from "@/components/common/page/create-section-page";
import { legalPageConfig } from "@/config/pages/legal.config";

/** Terms of service. */
const page = createSectionPage({ page: "terms", path: "/terms/", config: legalPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
