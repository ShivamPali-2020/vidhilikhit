import type { SectionDefinition, HeroContent } from "@/types";
import { Hero } from "./Hero";
import { heroSchema, heroVariants } from "./hero.schema";

/** Registry entry for the hero section. */
export const heroSection: SectionDefinition<HeroContent> = {
  schema: heroSchema,
  variants: heroVariants,
  component: Hero,
  top: true,
};

export { Hero, heroSchema };
