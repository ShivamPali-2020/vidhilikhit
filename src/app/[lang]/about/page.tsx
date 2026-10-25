import { createSectionPage } from "@/components/common/page/create-section-page";
import { aboutPageConfig } from "@/config/pages/about.config";
import { personJsonLd } from "@/lib/seo/json-ld";

/** About Siddhesh: his lineage and story. */
const page = createSectionPage({
  page: "about",
  path: "/about/",
  config: aboutPageConfig,
  jsonLd: (_locale, content) => [personJsonLd(content.meta.description)],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
