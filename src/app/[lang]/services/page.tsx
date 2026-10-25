import { createSectionPage } from "@/components/common/page/create-section-page";
import { servicesPageConfig } from "@/config/pages/services.config";

/** Consultations: every service with filters, how it works, FAQ. */
const page = createSectionPage({ page: "services", path: "/services/", config: servicesPageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
