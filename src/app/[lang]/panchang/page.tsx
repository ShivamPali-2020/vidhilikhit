import { createSectionPage } from "@/components/common/page/create-section-page";
import { panchangPageConfig } from "@/config/pages/panchang.config";
import { toolJsonLd } from "@/lib/seo/json-ld";

/** Daily panchang for any date and place. */
const page = createSectionPage({
  page: "panchang",
  path: "/panchang/",
  config: panchangPageConfig,
  jsonLd: (locale, content) => [
    toolJsonLd(locale, "/panchang/", content.meta.breadcrumb ?? content.meta.title, content.meta.description),
  ],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
