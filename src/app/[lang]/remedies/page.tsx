import { createSectionPage } from "@/components/common/page/create-section-page";
import { remediesPageConfig } from "@/config/pages/remedies.config";

/** Remedies: the six traditions Siddhesh prescribes from. */
const page = createSectionPage({ page: "remedies", path: "/remedies/", config: remediesPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
