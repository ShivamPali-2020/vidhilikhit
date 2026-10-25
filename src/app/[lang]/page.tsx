import { createSectionPage } from "@/components/common/page/create-section-page";
import { homePageConfig } from "@/config/pages/home.config";
import { businessJsonLd, websiteJsonLd } from "@/lib/seo/json-ld";

/** Home page: sections from `home.config.ts`, content from `src/content/<lang>/home.json`. */
const page = createSectionPage({
  page: "home",
  path: "/",
  config: homePageConfig,
  jsonLd: (locale) => [businessJsonLd(locale), websiteJsonLd(locale)],
});

export const generateMetadata = page.generateMetadata;
export default page.Page;
