import type { PageHeroContent, SectionDefinition } from "@/types";
import { PageHero } from "./PageHero";
import { pageHeroSchema, pageHeroVariants } from "./page-hero.schema";

/** Registry entry for the inner-page hero. */
export const pageHeroSection: SectionDefinition<PageHeroContent> = {
  schema: pageHeroSchema,
  variants: pageHeroVariants,
  component: PageHero,
  top: true,
};
