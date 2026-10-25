import type { JourneyContent, SectionDefinition } from "@/types";
import { Journey } from "./Journey";
import { journeySchema, journeyVariants } from "./journey.schema";

/** Registry entry for the journey ("how it works") section. */
export const journeySection: SectionDefinition<JourneyContent> = {
  schema: journeySchema,
  variants: journeyVariants,
  component: Journey,
};
