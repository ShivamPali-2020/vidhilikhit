import type { RashifalHubContent, SectionDefinition } from "@/types";
import { rashifalHubSchema, rashifalHubVariants } from "./rashifal-hub.schema";
import { RashifalHub } from "./RashifalHub";

/** Registry entry for the Rashifal hub grid. */
export const rashifalHubSection: SectionDefinition<RashifalHubContent> = {
  schema: rashifalHubSchema,
  variants: rashifalHubVariants,
  component: RashifalHub,
};
