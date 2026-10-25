import { createSectionPage } from "@/components/common/page/create-section-page";
import { manglikPageConfig } from "@/config/pages/manglik.config";
import { toolJsonLd } from "@/lib/seo/json-ld";

/** Manglik dosha check with traditional cancellations. */
const page = createSectionPage({
  page: "manglik",
  path: "/manglik-dosha/",
  config: manglikPageConfig,
  jsonLd: (locale, content) => [
    toolJsonLd(locale, "/manglik-dosha/", content.meta.breadcrumb ?? content.meta.title, content.meta.description),
  ],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
