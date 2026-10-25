import type { MeetSiddheshContent, SectionDefinition } from "@/types";
import { MeetSiddhesh } from "./MeetSiddhesh";
import { meetSiddheshSchema, meetSiddheshVariants } from "./meet-siddhesh.schema";

/** Registry entry for the "Meet Siddhesh" section. */
export const meetSiddheshSection: SectionDefinition<MeetSiddheshContent> = {
  schema: meetSiddheshSchema,
  variants: meetSiddheshVariants,
  component: MeetSiddhesh,
};
