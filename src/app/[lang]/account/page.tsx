import { createSectionPage } from "@/components/common/page/create-section-page";
import { accountPageConfig } from "@/config/pages/account.config";

/** Sign in, then see bookings, saved kundlis and your details. Private, so never indexed. */
const page = createSectionPage({ page: "account", path: "/account/", config: accountPageConfig, noindex: true });

export const generateMetadata = page.generateMetadata;
export default page.Page;
