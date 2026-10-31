import type { PanchangToolContent, SectionDefinition } from "@/types";
import { panchangToolSchema, panchangToolVariants } from "./panchang-tool.schema";
import { PanchangToolSection } from "./PanchangToolSection";

/** Registry entry for the Panchang tool. */
export const panchangToolSection: SectionDefinition<PanchangToolContent> = {
  schema: panchangToolSchema,
  variants: panchangToolVariants,
  component: PanchangToolSection,
};
