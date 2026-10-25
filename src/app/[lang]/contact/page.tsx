import { createSectionPage } from "@/components/common/page/create-section-page";
import { contactPageConfig } from "@/config/pages/contact.config";
import { businessJsonLd } from "@/lib/seo/json-ld";

/** Contact: WhatsApp, phone, email, address and a message composer. */
const page = createSectionPage({
  page: "contact",
  path: "/contact/",
  config: contactPageConfig,
  jsonLd: (locale) => [businessJsonLd(locale)],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
