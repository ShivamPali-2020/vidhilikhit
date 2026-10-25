import type { ManglikToolContent, SectionDefinition } from "@/types";
import { manglikToolSchema, manglikToolVariants } from "./manglik-tool.schema";
import { ManglikToolSection } from "./ManglikToolSection";

/** Registry entry for the Manglik check tool. */
export const manglikToolSection: SectionDefinition<ManglikToolContent> = {
  schema: manglikToolSchema,
  variants: manglikToolVariants,
  component: ManglikToolSection,
};
