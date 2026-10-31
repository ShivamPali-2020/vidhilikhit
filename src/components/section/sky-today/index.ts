import type { SectionDefinition, SkyTodayContent } from "@/types";
import { skyTodaySchema, skyTodayVariants } from "./sky-today.schema";
import { SkyToday } from "./SkyToday";

/** Registry entry for "Today in the Sky". */
export const skyTodaySection: SectionDefinition<SkyTodayContent> = {
  schema: skyTodaySchema,
  variants: skyTodayVariants,
  component: SkyToday,
};
