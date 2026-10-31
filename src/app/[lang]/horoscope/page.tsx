import { createSectionPage } from "@/components/common/page/create-section-page";
import { horoscopePageConfig } from "@/config/pages/horoscope.config";

/** Rashifal hub: all twelve rashis for today, tomorrow, this week and this month. */
const page = createSectionPage({ page: "horoscope", path: "/horoscope/", config: horoscopePageConfig });

export const generateMetadata = page.generateMetadata;
export default page.Page;
