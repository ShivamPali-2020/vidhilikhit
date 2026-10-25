import type { MilanToolContent, SectionDefinition } from "@/types";
import { milanToolSchema, milanToolVariants } from "./milan-tool.schema";
import { MilanToolSection } from "./MilanToolSection";

/** Registry entry for the Kundli Milan tool. */
export const milanToolSection: SectionDefinition<MilanToolContent> = {
  schema: milanToolSchema,
  variants: milanToolVariants,
  component: MilanToolSection,
};
