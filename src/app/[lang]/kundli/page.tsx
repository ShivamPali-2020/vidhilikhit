import { createSectionPage } from "@/components/common/page/create-section-page";
import { kundliPageConfig } from "@/config/pages/kundli.config";
import { toolJsonLd } from "@/lib/seo/json-ld";

/** Free Janam Kundli: birth details in, a complete Vedic chart out. */
const page = createSectionPage({
  page: "kundli",
  path: "/kundli/",
  config: kundliPageConfig,
  jsonLd: (locale, content) => [
    toolJsonLd(locale, "/kundli/", content.meta.breadcrumb ?? content.meta.title, content.meta.description),
  ],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
