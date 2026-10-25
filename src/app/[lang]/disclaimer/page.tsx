import { createSectionPage } from "@/components/common/page/create-section-page";
import { legalPageConfig } from "@/config/pages/legal.config";

/** Disclaimer. */
const page = createSectionPage({ page: "disclaimer", path: "/disclaimer/", config: legalPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
