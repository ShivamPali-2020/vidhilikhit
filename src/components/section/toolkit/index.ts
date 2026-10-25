import type { SectionDefinition, ToolkitContent } from "@/types";
import { toolkitSchema, toolkitVariants } from "./toolkit.schema";
import { Toolkit } from "./Toolkit";

/** Registry entry for the free-tools grid. */
export const toolkitSection: SectionDefinition<ToolkitContent> = {
  schema: toolkitSchema,
  variants: toolkitVariants,
  component: Toolkit,
};
