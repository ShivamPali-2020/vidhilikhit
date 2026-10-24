import type { SectionContentMap, SectionDefinition, SectionType } from "@/types";
import { heroSection } from "./hero";

/**
 * Every section the site can render, keyed by type. TypeScript fails the build
 * if a type in `SectionContentMap` (src/types/section.ts) is missing here.
 * How to add a section: docs/sections/SKILL.md.
 */
export const sectionRegistry: { [K in SectionType]: SectionDefinition<SectionContentMap[K]> } = {
  hero: heroSection,
};

/**
 * Looks up a section for rendering. The content handed to the component is
 * always produced by this same definition's schema, so treating the content
 * type as `unknown` here is safe.
 */
export const getSectionDefinition = (type: SectionType): SectionDefinition<unknown> =>
  sectionRegistry[type] as unknown as SectionDefinition<unknown>;
