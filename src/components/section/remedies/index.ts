import type { RemediesContent, SectionDefinition } from "@/types";
import { Remedies } from "./Remedies";
import { remediesSchema, remediesVariants } from "./remedies.schema";

/** Registry entry for the remedies section. */
export const remediesSection: SectionDefinition<RemediesContent> = {
  schema: remediesSchema,
  variants: remediesVariants,
  component: Remedies,
};
