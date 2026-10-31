import { createSectionPage } from "@/components/common/page/create-section-page";
import { kundliMatchingPageConfig } from "@/config/pages/kundli-matching.config";
import { toolJsonLd } from "@/lib/seo/json-ld";

/** Kundli Milan: Ashtakoota guna matching for two charts. */
const page = createSectionPage({
  page: "kundliMatching",
  path: "/kundli-matching/",
  config: kundliMatchingPageConfig,
  jsonLd: (locale, content) => [
    toolJsonLd(locale, "/kundli-matching/", content.meta.breadcrumb ?? content.meta.title, content.meta.description),
  ],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
