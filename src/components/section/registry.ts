import type { SectionContentMap, SectionDefinition, SectionType } from "@/types";
import { consultationsSection } from "./consultations";
import { contactSection } from "./contact";
import { faqSection } from "./faq";
import { finalCtaSection } from "./final-cta";
import { heroSection } from "./hero";
import { journeySection } from "./journey";
import { legalSection } from "./legal";
import { meetSiddheshSection } from "./meet-siddhesh";
import { pageHeroSection } from "./page-hero";
import { remediesSection } from "./remedies";
import { reviewsSection } from "./reviews";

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
  remedies: remediesSection,
  faq: faqSection,
  "final-cta": finalCtaSection,
  contact: contactSection,
  legal: legalSection,
};

/**
 * Looks up a section for rendering. The content handed to the component is
 * always produced by this same definition's schema, so treating the content
 * type as `unknown` here is safe.
 */
export const getSectionDefinition = (type: SectionType): SectionDefinition<unknown> =>
  sectionRegistry[type] as unknown as SectionDefinition<unknown>;
