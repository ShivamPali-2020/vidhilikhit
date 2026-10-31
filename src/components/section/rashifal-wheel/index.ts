import type { RashifalWheelContent, SectionDefinition } from "@/types";
import { rashifalWheelSchema, rashifalWheelVariants } from "./rashifal-wheel.schema";
import { RashifalWheel } from "./RashifalWheel";

/** Registry entry for the home page's Rashifal wheel. */
export const rashifalWheelSection: SectionDefinition<RashifalWheelContent> = {
  schema: rashifalWheelSchema,
  variants: rashifalWheelVariants,
  component: RashifalWheel,
};
