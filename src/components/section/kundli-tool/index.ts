import type { KundliToolContent, SectionDefinition } from "@/types";
import { kundliToolSchema, kundliToolVariants } from "./kundli-tool.schema";
import { KundliToolSection } from "./KundliToolSection";

/** Registry entry for the Janam Kundli tool. */
export const kundliToolSection: SectionDefinition<KundliToolContent> = {
  schema: kundliToolSchema,
  variants: kundliToolVariants,
  component: KundliToolSection,
};
