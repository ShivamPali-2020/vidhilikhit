import type { SectionContentMap, SectionDefinition, SectionType } from "@/types";
import { accountSection } from "./account";
import { consultationsSection } from "./consultations";
import { contactSection } from "./contact";
import { faqSection } from "./faq";
import { finalCtaSection } from "./final-cta";
import { heroSection } from "./hero";
import { journeySection } from "./journey";
import { kundliToolSection } from "./kundli-tool";
import { legalSection } from "./legal";
import { manglikToolSection } from "./manglik-tool";
import { meetSiddheshSection } from "./meet-siddhesh";
import { milanToolSection } from "./milan-tool";
import { pageHeroSection } from "./page-hero";
import { panchangToolSection } from "./panchang-tool";
import { rashifalHubSection } from "./rashifal-hub";
import { rashifalWheelSection } from "./rashifal-wheel";
import { remediesSection } from "./remedies";
import { reviewFormSection } from "./review-form";
import { reviewsSection } from "./reviews";
import { skyTodaySection } from "./sky-today";
import { toolkitSection } from "./toolkit";

/**
 * Every section the site can render, keyed by type. TypeScript fails the build
 * if a type in `SectionContentMap` (src/types/section.ts) is missing here.
 * How to add a section: docs/sections/SKILL.md.
 */
export const sectionRegistry: { [K in SectionType]: SectionDefinition<SectionContentMap[K]> } = {
  hero: heroSection,
  "page-hero": pageHeroSection,
  consultations: consultationsSection,
  "meet-siddhesh": meetSiddheshSection,
  journey: journeySection,
  reviews: reviewsSection,
  "review-form": reviewFormSection,
  remedies: remediesSection,
  faq: faqSection,
  "final-cta": finalCtaSection,
  contact: contactSection,
  legal: legalSection,
  "kundli-tool": kundliToolSection,
  "manglik-tool": manglikToolSection,
  "milan-tool": milanToolSection,
  "panchang-tool": panchangToolSection,
  "rashifal-hub": rashifalHubSection,
  "rashifal-wheel": rashifalWheelSection,
  "sky-today": skyTodaySection,
  toolkit: toolkitSection,
  account: accountSection,
};

/**
 * Looks up a section for rendering. The content handed to the component is
 * always produced by this same definition's schema, so treating the content
 * type as `unknown` here is safe.
 */
export const getSectionDefinition = (type: SectionType): SectionDefinition<unknown> =>
  sectionRegistry[type] as unknown as SectionDefinition<unknown>;
